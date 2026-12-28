using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using IntecHub.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace IntecHub.Api.Features;

public record ShareRequest(int Days);
public record SharedPerson(string Name, string JobTitle, Stage Stage, DateTime? InterviewAtUtc);
public record SharedVacancy(string Reference, string Title, JobType Type, string Location, DateOnly OpenedOn, int Submitted, int Interview, int Offer, List<SharedPerson> People);
public record SharedPage(string Client, string Consultant, DateTime ExpiresAtUtc, int FilledThisYear, List<SharedVacancy> Vacancies);

/// <summary>A private address for a client: the open vacancies and how far they are, without an account and without personal details.</summary>
public static class Share
{
    public static void MapShare(this IEndpointRouteBuilder api)
    {
        api.MapPost("/clients/{id:int}/share", async (int id, ShareRequest r, AppDbContext db, ClaimsPrincipal me) =>
        {
            var (c, no) = await Clients.FindAsync(id, db, me);
            if (c is null) return no!;
            if (r.Days is < 1 or > 90) return Auth.Problem(400, "A link works for 1 to 90 days.");
            var token = Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(32));
            var now = DateTime.UtcNow;
            db.Add(new ShareLink { ClientId = id, TokenHash = Hash(token), CreatedBy = me.Identity!.Name!, CreatedAtUtc = now, ExpiresAtUtc = now.AddDays(r.Days) });
            db.Log(me, "Client", id, $"Made a progress link for {c.Name}, {r.Days} days");
            await db.SaveChangesAsync();
            return Results.Ok(new { token }); // shown once, it cannot be read again
        });

        api.MapDelete("/share/{id:int}", async (int id, AppDbContext db, ClaimsPrincipal me) =>
        {
            var link = await db.ShareLinks.Include(x => x.Client).SingleOrDefaultAsync(x => x.Id == id);
            if (link is null) return Auth.Problem(404, "This link does not exist any more.");
            if (!Clients.MayEdit(me, link.Client)) return Auth.Problem(403, "This client belongs to another consultant.");
            db.Remove(link);
            db.Log(me, "Client", link.ClientId, $"Stopped a progress link for {link.Client.Name}");
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        api.MapGet("/public/share/{token}", async (string token, AppDbContext db, TimeProvider clock) =>
        {
            var (hash, now) = (Hash(token), clock.GetUtcNow().UtcDateTime);
            var link = await db.ShareLinks.Include(x => x.Client).ThenInclude(x => x.Owner).SingleOrDefaultAsync(x => x.TokenHash == hash && x.ExpiresAtUtc > now);
            if (link is null) return Auth.Problem(404, "This link does not work any more.");
            link.LastOpenedAtUtc = now;
            await db.SaveChangesAsync();
            var year = new DateOnly(clock.Today().Year, 1, 1);
            var open = await db.Vacancies.AsNoTracking().Include(x => x.Submissions).ThenInclude(x => x.Candidate).Include(x => x.Submissions).ThenInclude(x => x.Interviews.Where(i => i.Status == InterviewStatus.Planned))
                .AsSplitQuery().Where(x => x.ClientId == link.ClientId && x.Status == VacancyStatus.Open).OrderByDescending(x => x.OpenedOn).ToListAsync();
            return Results.Ok(new SharedPage(link.Client.Name, $"{link.Client.Owner.FirstName} {link.Client.Owner.LastName}", link.ExpiresAtUtc,
                await db.Vacancies.CountAsync(x => x.ClientId == link.ClientId && x.Status == VacancyStatus.Filled && x.ClosedOn >= year),
                [.. open.Select(v => new SharedVacancy(v.Reference, v.Title, v.Type, v.Location, v.OpenedOn, Count(v, Stage.Submitted), Count(v, Stage.Interview), Count(v, Stage.Offer),
                    // Only people the client already meets, and only the first letter of the last name.
                    [.. v.Submissions.Where(x => x.Stage is Stage.Interview or Stage.Offer).OrderByDescending(x => x.Stage).ThenBy(x => x.Id)
                        .Select(x => new SharedPerson($"{x.Candidate.FirstName} {x.Candidate.LastName[0]}.", x.Candidate.JobTitle, x.Stage, x.Interviews.OrderBy(i => i.StartsAtUtc).FirstOrDefault()?.StartsAtUtc))]))]));
        }).AllowAnonymous();
    }

    private static int Count(Vacancy v, Stage stage) => v.Submissions.Count(x => x.Stage == stage);
    private static string Hash(string token) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
}
