using System.Security.Claims;
using IntecHub.Api.Data;
using IntecHub.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace IntecHub.Api.Features;

public record CandidateRow(int Id, string Name, string Email, string JobTitle, string Area, string Location, DateOnly CreatedOn, int Live, bool Placed);
public enum CandidateState { Available, InProcess, Placed }
public record CandidateFilter(string? Area, string? Q, int? NotOn, int? Skill);
public record CandidateCounts(int Available, int InProcess, int Placed);
public record HistoryRow(int VacancyId, string Reference, string Title, string Client, Stage Stage, DateOnly SubmittedOn, DateOnly ChangedOn);
public record CvInfo(string FileName, int Size, string UploadedBy, DateTime UploadedAtUtc);
public record CandidateDetail(int Id, string FirstName, string LastName, string Name, string Email, string? Phone, string JobTitle, string Area, string Location, DateOnly CreatedOn, DateOnly? AvailableFrom,
    string? Summary, CandidateState State, bool FromUpload, bool Erased, List<SkillRow> Skills, CvInfo? Cv, List<HistoryRow> History);
public record CandidateInput(string? FirstName, string? LastName, string? Email, string? Phone, string? JobTitle, string? Area, string? Location, DateOnly? AvailableFrom, string? Summary, int[]? SkillIds);
public record OptionRow(int Id, string Name);
public record SkillOption(int Id, string Name, string Area);

public static class Candidates
{
    public static void MapCandidates(this IEndpointRouteBuilder api)
    {
        api.MapGet("/options", async (AppDbContext db) => new
        {
            Areas = Areas.All,
            Clients = await db.Clients.OrderBy(x => x.Name).Select(x => new OptionRow(x.Id, x.Name)).ToListAsync(),
            Consultants = await db.Users.Where(x => x.Role == Role.Consultant).OrderBy(x => x.FirstName).Select(x => new OptionRow(x.Id, x.FirstName + " " + x.LastName)).ToListAsync(),
            Team = await db.Users.Where(x => x.IsActive).OrderBy(x => x.FirstName).Select(x => new OptionRow(x.Id, x.FirstName + " " + x.LastName)).ToListAsync(),
            Skills = await db.Skills.OrderBy(x => x.Name).Select(x => new SkillOption(x.Id, x.Name, x.Area)).ToListAsync(),
        });

        api.MapGet("/candidates", async (AppDbContext db, [AsParameters] CandidateFilter filter, CandidateState? state, int page = 1) => await Rows(db, filter, state).PageAsync(page));

        api.MapGet("/candidates/excel", async (AppDbContext db, [AsParameters] CandidateFilter filter, CandidateState? state, TimeProvider clock, ClaimsPrincipal me) =>
        {
            var rows = await Rows(db, filter, state).ToListAsync();
            db.Log(me, "Candidate", null, $"Exported {rows.Count} candidates to Excel");
            await db.SaveChangesAsync();
            var file = ExcelFile.Write(("Candidates", ["Name", "Email", "Job title", "Area", "Location", "Added", "Status"],
                rows.Select(x => new object?[] { x.Name, x.Email, x.JobTitle, x.Area, x.Location, x.CreatedOn, x.Placed ? "Placed" : x.Live > 0 ? "In process" : "Available" })));
            return Results.File(file, ExcelFile.ContentType, $"candidates_{clock.Today():yyyy-MM-dd}.xlsx");
        });

        api.MapGet("/candidates/counts", async (AppDbContext db, [AsParameters] CandidateFilter filter) => new CandidateCounts(
            await Filtered(db, filter, CandidateState.Available).CountAsync(),
            await Filtered(db, filter, CandidateState.InProcess).CountAsync(),
            await Filtered(db, filter, CandidateState.Placed).CountAsync()));

        api.MapGet("/candidates/{id:int}", async (int id, AppDbContext db) =>
        {
            var c = await db.Candidates.AsNoTracking().Include(x => x.Skills).SingleOrDefaultAsync(x => x.Id == id);
            if (c is null) return Auth.Problem(404, "This candidate does not exist.");
            var history = await db.Submissions.Where(x => x.CandidateId == id).OrderByDescending(x => x.ChangedOn).ThenByDescending(x => x.Id)
                .Select(x => new HistoryRow(x.VacancyId, x.Vacancy.Reference, x.Vacancy.Title, x.Vacancy.Client.Name, x.Stage, x.SubmittedOn, x.ChangedOn)).ToListAsync();
            var cv = await db.CandidateFiles.Where(x => x.CandidateId == id).Select(x => new CvInfo(x.FileName, x.Size, x.UploadedBy, x.UploadedAtUtc)).SingleOrDefaultAsync();
            var state = history.Any(x => x.Stage == Stage.Placed) ? CandidateState.Placed : history.Any(x => Pipeline.Live.Contains(x.Stage)) ? CandidateState.InProcess : CandidateState.Available;
            return Results.Ok(new CandidateDetail(c.Id, c.FirstName, c.LastName, $"{c.FirstName} {c.LastName}", c.Email, c.Phone, c.JobTitle, c.Area, c.Location, c.CreatedOn, c.AvailableFrom, c.Summary,
                state, c.ImportBatchId is not null, c.ErasedOn is not null, [.. c.Skills.OrderBy(x => x.Name).Select(x => new SkillRow(x.Id, x.Name))], cv, history));
        });

        api.MapPost("/candidates", async (CandidateInput r, AppDbContext db, ClaimsPrincipal me, TimeProvider clock) =>
        {
            if (Check(r) is { } error) return Auth.Problem(400, error);
            var c = new Candidate { FirstName = "", LastName = "", Email = "", JobTitle = "", Area = "", Location = "", CreatedOn = clock.Today() };
            await ApplyAsync(c, r, db);
            if (await TakenAsync(c.Email, 0, db) is { } taken) return taken;
            await db.AddAndLogAsync(me, c, "Candidate", x => x.Id, $"Added {c.FirstName} {c.LastName}");
            return Results.Created($"/api/candidates/{c.Id}", new { c.Id });
        });

        api.MapPut("/candidates/{id:int}", async (int id, CandidateInput r, AppDbContext db, ClaimsPrincipal me) =>
        {
            if (Check(r) is { } error) return Auth.Problem(400, error);
            var c = await db.Candidates.Include(x => x.Skills).SingleOrDefaultAsync(x => x.Id == id && x.ErasedOn == null);
            if (c is null) return Auth.Problem(404, "This candidate does not exist.");
            await ApplyAsync(c, r, db);
            if (await TakenAsync(c.Email, id, db) is { } taken) return taken;
            db.Log(me, "Candidate", id, $"Changed {c.FirstName} {c.LastName}");
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        // The right to be forgotten: everything about the person goes, the numbers of the business stay.
        api.MapPost("/candidates/{id:int}/erase", async (int id, AppDbContext db, ClaimsPrincipal me, TimeProvider clock) =>
        {
            var c = await db.Candidates.Include(x => x.Skills).SingleOrDefaultAsync(x => x.Id == id && x.ErasedOn == null);
            if (c is null) return Auth.Problem(404, "This candidate does not exist.");
            if (await db.Submissions.AnyAsync(x => x.CandidateId == id && Pipeline.Live.Contains(x.Stage))) return Auth.Problem(409, "This person is still in a process. Reject them there first.");
            await using var transaction = await db.Database.BeginTransactionAsync();
            await db.CandidateFiles.Where(x => x.CandidateId == id).ExecuteDeleteAsync();
            await db.Notes.Where(x => x.CandidateId == id).ExecuteDeleteAsync();
            await db.Tasks.Where(x => x.CandidateId == id).ExecuteDeleteAsync();
            await db.Interviews.Where(x => x.Submission.CandidateId == id).ExecuteUpdateAsync(s => s.SetProperty(x => x.Feedback, (string?)null).SetProperty(x => x.Place, (string?)null));
            // The log keeps what happened, without the name.
            var name = $"{c.FirstName} {c.LastName}";
            await db.AuditEntries.Where(x => x.Text.Contains(name)).ExecuteUpdateAsync(s => s.SetProperty(x => x.Text, x => x.Text.Replace(name, $"candidate {id}")));
            (c.FirstName, c.LastName, c.Email, c.Phone, c.Summary, c.AvailableFrom, c.ErasedOn) = ("Erased", $"candidate {id}", $"erased-{id}@erased.invalid", null, null, null, clock.Today());
            c.Skills.Clear();
            db.Log(me, "Candidate", id, $"Erased the personal data of candidate {id}");
            await db.SaveChangesAsync();
            await transaction.CommitAsync();
            return Results.NoContent();
        }).RequireAuthorization(p => p.RequireRole(nameof(Role.Director), nameof(Role.Operations)));
    }

    private static string? Check(CandidateInput r)
    {
        var errors = new List<string>();
        if (!r.FirstName.IsText(1, 40) || !r.LastName.IsText(1, 40)) errors.Add("Enter the first and the last name.");
        if (r.Email?.Trim().ToLowerInvariant() is not { } email || !CandidateImport.IsEmail(email)) errors.Add("Enter a real email address.");
        if (!r.JobTitle.IsText(2, 80)) errors.Add("Enter a job title.");
        if (!r.Location.IsText(2, 60)) errors.Add("Enter a location.");
        if (!Areas.All.Contains(r.Area)) errors.Add("Choose an area.");
        if (!IsPhone(r.Phone)) errors.Add("The phone number may have digits, spaces and a + at the start.");
        if (r.Summary?.Length > 1000) errors.Add("The summary is longer than 1,000 characters.");
        return errors.Count > 0 ? string.Join(" ", errors) : null;
    }

    public static bool IsPhone(string? phone) => phone.OrNull() is not { } p || (p.Length <= 30 && p.Count(char.IsAsciiDigit) >= 6 && p.TrimStart('+').All(c => char.IsAsciiDigit(c) || c is ' ' or '(' or ')'));

    private static async Task ApplyAsync(Candidate c, CandidateInput r, AppDbContext db)
    {
        (c.FirstName, c.LastName, c.Email, c.Phone) = (r.FirstName!.Trim(), r.LastName!.Trim(), r.Email!.Trim().ToLowerInvariant(), r.Phone.OrNull());
        (c.JobTitle, c.Area, c.Location, c.AvailableFrom, c.Summary) = (r.JobTitle!.Trim(), r.Area!, r.Location!.Trim(), r.AvailableFrom, r.Summary.OrNull());
        await db.SetSkillsAsync(c.Skills, r.SkillIds);
    }

    private static async Task<IResult?> TakenAsync(string email, int id, AppDbContext db) =>
        await db.Candidates.AnyAsync(x => x.Email == email && x.Id != id) ? Auth.Problem(409, "Another candidate already has this email address.") : null;

    private static IQueryable<CandidateRow> Rows(AppDbContext db, CandidateFilter filter, CandidateState? state) =>
        Filtered(db, filter, state).OrderByDescending(x => x.CreatedOn).ThenByDescending(x => x.Id)
            .Select(x => new CandidateRow(x.Id, x.FirstName + " " + x.LastName, x.Email, x.JobTitle, x.Area, x.Location, x.CreatedOn,
                db.Submissions.Count(s => s.CandidateId == x.Id && Pipeline.Live.Contains(s.Stage)), db.Submissions.Any(s => s.CandidateId == x.Id && s.Stage == Stage.Placed)));

    private static IQueryable<Candidate> Filtered(AppDbContext db, CandidateFilter f, CandidateState? state)
    {
        var query = db.Candidates.Where(x => x.ErasedOn == null);
        if (!string.IsNullOrEmpty(f.Area)) query = query.Where(x => x.Area == f.Area);
        if (f.Skill is not null) query = query.Where(x => x.Skills.Any(s => s.Id == f.Skill));
        if (f.NotOn is not null) query = query.Where(x => !db.Submissions.Any(s => s.VacancyId == f.NotOn && s.CandidateId == x.Id));
        if (f.Q?.Trim() is { Length: > 0 } text)
            query = query.Where(x => (x.FirstName + " " + x.LastName).Contains(text) || x.JobTitle.Contains(text) || x.Email.Contains(text));
        // Everybody is in exactly one state. A placement counts more than another process that is still running.
        return state switch
        {
            CandidateState.Placed => query.Where(x => db.Submissions.Any(s => s.CandidateId == x.Id && s.Stage == Stage.Placed)),
            CandidateState.InProcess => query.Where(x => !db.Submissions.Any(s => s.CandidateId == x.Id && s.Stage == Stage.Placed) && db.Submissions.Any(s => s.CandidateId == x.Id && Pipeline.Live.Contains(s.Stage))),
            CandidateState.Available => query.Where(x => !db.Submissions.Any(s => s.CandidateId == x.Id && (s.Stage == Stage.Placed || Pipeline.Live.Contains(s.Stage)))),
            _ => query,
        };
    }
}
