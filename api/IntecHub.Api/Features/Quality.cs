using System.Security.Claims;
using IntecHub.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace IntecHub.Api.Features;

public record QualityCheck(string Key, string Name, string Text, int Problems, int Total);
public record QualityRow(int Id, string Name, string Text);
public record DuplicatePerson(int Id, string Name, string Email, string? Phone, string JobTitle, string Location, DateOnly CreatedOn, int Vacancies);
public record MergeRequest(int Keep, int Remove);

/// <summary>Finds gaps and double records, because a report is only as good as its data.</summary>
public static class Quality
{
    public static void MapQuality(this IEndpointRouteBuilder api)
    {
        var group = api.MapGroup("/quality").RequireAuthorization(p => p.RequireRole(nameof(Role.Director), nameof(Role.Operations), nameof(Role.Resourcer)));

        group.MapGet("", async (AppDbContext db) =>
        {
            var (people, open) = (await db.Candidates.CountAsync(x => x.ErasedOn == null), await db.Vacancies.CountAsync(x => x.Status == VacancyStatus.Open));
            var list = new List<QualityCheck>();
            foreach (var (key, name, text) in Checks)
                list.Add(new(key, name, text, await Find(db, key)!.CountAsync(), key.StartsWith("vacancy") ? open : key.StartsWith("client") ? await db.Clients.CountAsync() : people));
            return new { Checks = list, Duplicates = await DuplicatesAsync(db) };
        });

        group.MapGet("/{key}", async (string key, AppDbContext db) =>
            Find(db, key) is { } query ? Results.Ok(await query.Take(50).ToListAsync()) : Auth.Problem(404, "This check does not exist."));

        // Everything from the second record moves to the first one, then the second one is deleted.
        group.MapPost("/merge", async (MergeRequest r, AppDbContext db, ClaimsPrincipal me) =>
        {
            if (r.Keep == r.Remove) return Auth.Problem(400, "Choose two different people.");
            var both = await db.Candidates.Include(x => x.Skills).Where(x => (x.Id == r.Keep || x.Id == r.Remove) && x.ErasedOn == null).ToListAsync();
            if (both.Count != 2) return Auth.Problem(404, "One of these people does not exist any more.");
            var (keep, remove) = (both.Single(x => x.Id == r.Keep), both.Single(x => x.Id == r.Remove));
            // Only records that the check itself calls doubles. Without this, one wrong number would join two strangers for good.
            if (!Same(keep, remove)) return Auth.Problem(409, "These two records do not look like the same person.");
            var shared = await db.Submissions.Where(x => x.CandidateId == keep.Id).Select(x => x.VacancyId).Intersect(db.Submissions.Where(x => x.CandidateId == remove.Id).Select(x => x.VacancyId)).AnyAsync();
            if (shared) return Auth.Problem(409, "Both records are on the same vacancy, so they cannot be joined.");

            await using var transaction = await db.Database.BeginTransactionAsync();
            await db.Submissions.Where(x => x.CandidateId == remove.Id).ExecuteUpdateAsync(s => s.SetProperty(x => x.CandidateId, keep.Id));
            await db.Notes.Where(x => x.CandidateId == remove.Id).ExecuteUpdateAsync(s => s.SetProperty(x => x.CandidateId, keep.Id));
            await db.Tasks.Where(x => x.CandidateId == remove.Id).ExecuteUpdateAsync(s => s.SetProperty(x => x.CandidateId, keep.Id));
            if (!await db.CandidateFiles.AnyAsync(x => x.CandidateId == keep.Id))
                await db.CandidateFiles.Where(x => x.CandidateId == remove.Id).ExecuteUpdateAsync(s => s.SetProperty(x => x.CandidateId, keep.Id));
            (keep.Phone, keep.Summary, keep.AvailableFrom) = (keep.Phone ?? remove.Phone, keep.Summary ?? remove.Summary, keep.AvailableFrom ?? remove.AvailableFrom);
            if (remove.CreatedOn < keep.CreatedOn) keep.CreatedOn = remove.CreatedOn;
            keep.Skills.AddRange(remove.Skills.Except(keep.Skills).ToList());
            db.Remove(remove);
            db.Log(me, "Candidate", keep.Id, $"Joined two records of {keep.FirstName} {keep.LastName}, removed {remove.Email}");
            await db.SaveChangesAsync();
            await transaction.CommitAsync();
            return Results.NoContent();
        });
    }

    private static readonly (string Key, string Name, string Text)[] Checks =
    [
        ("candidate-phone", "Candidates without a phone number", "Nobody can call them"),
        ("candidate-skills", "Candidates without skills", "Matching cannot find them"),
        ("candidate-available", "Candidates without a start date", "Ask when they can start"),
        ("vacancy-skills", "Open vacancies without skills", "No automatic matches"),
        ("vacancy-empty", "Open vacancies with nobody in process", "The client is waiting"),
        ("client-contact", "Clients without a contact", "Nobody to talk to"),
    ];

    private static IQueryable<QualityRow>? Find(AppDbContext db, string key)
    {
        var people = db.Candidates.Where(x => x.ErasedOn == null);
        var open = db.Vacancies.Where(x => x.Status == VacancyStatus.Open);
        return key switch
        {
            "candidate-phone" => People(people.Where(x => x.Phone == null)),
            "candidate-skills" => People(people.Where(x => !x.Skills.Any())),
            "candidate-available" => People(people.Where(x => x.AvailableFrom == null)),
            "vacancy-skills" => Jobs(open.Where(x => !x.Skills.Any())),
            "vacancy-empty" => Jobs(open.Where(x => !x.Submissions.Any(s => s.Stage != Stage.Rejected))),
            "client-contact" => db.Clients.Where(x => !x.Contacts.Any()).OrderBy(x => x.Id).Select(x => new QualityRow(x.Id, x.Name, x.Industry)),
            _ => null,
        };
        static IQueryable<QualityRow> People(IQueryable<Candidate> q) => q.OrderBy(x => x.Id).Select(x => new QualityRow(x.Id, x.FirstName + " " + x.LastName, x.JobTitle + ", " + x.Location));
        static IQueryable<QualityRow> Jobs(IQueryable<Vacancy> q) => q.OrderBy(x => x.Id).Select(x => new QualityRow(x.Id, x.Title, x.Reference + ", " + x.Client.Name));
    }

    private static bool Same(Candidate a, Candidate b) =>
        (a.FirstName.Equals(b.FirstName, StringComparison.OrdinalIgnoreCase) && a.LastName.Equals(b.LastName, StringComparison.OrdinalIgnoreCase)) || (a.Phone is not null && a.Phone == b.Phone);

    /// <summary>The same name or the same phone number, in groups. At most 20 groups at a time.</summary>
    private static async Task<List<List<DuplicatePerson>>> DuplicatesAsync(AppDbContext db)
    {
        var people = db.Candidates.Where(x => x.ErasedOn == null);
        var names = await people.GroupBy(x => new { x.FirstName, x.LastName }).Where(g => g.Count() > 1).OrderBy(g => g.Key.LastName).Take(20).Select(g => g.Key).ToListAsync();
        var phones = await people.Where(x => x.Phone != null).GroupBy(x => x.Phone).Where(g => g.Count() > 1).OrderBy(g => g.Key).Take(20).Select(g => g.Key).ToListAsync();
        var groups = new List<List<DuplicatePerson>>();
        foreach (var n in names) groups.Add(await List(people.Where(x => x.FirstName == n.FirstName && x.LastName == n.LastName)));
        foreach (var p in phones) groups.Add(await List(people.Where(x => x.Phone == p)));
        return [.. groups.DistinctBy(g => string.Join(',', g.Select(x => x.Id))).Take(20)];

        Task<List<DuplicatePerson>> List(IQueryable<Candidate> q) => q.OrderBy(x => x.Id).Take(5).Select(x => new DuplicatePerson(x.Id, x.FirstName + " " + x.LastName, x.Email, x.Phone, x.JobTitle, x.Location, x.CreatedOn,
            db.Submissions.Count(s => s.CandidateId == x.Id))).ToListAsync();
    }
}
