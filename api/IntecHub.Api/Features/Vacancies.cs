using System.Security.Claims;
using IntecHub.Api.Data;
using IntecHub.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace IntecHub.Api.Features;

public record Page<T>(List<T> Items, int Total, int PageNumber, int PageSize);
public record VacancyRow(int Id, string Reference, string Title, string Client, string Consultant, JobType Type, string Area, string Location,
    Workplace Workplace, decimal PayFrom, decimal PayTo, DateOnly OpenedOn, VacancyStatus Status, int Candidates);
public record CardRow(int Id, int CandidateId, string Name, string JobTitle, string Location, Stage Stage, DateOnly ChangedOn, decimal? AgreedPay, decimal? Fee, DateOnly? StartsOn, DateTime? InterviewAtUtc, string Version);
public record VacancyDetail(int Id, string Reference, string Title, int ClientId, string Client, string Industry, int ConsultantId, string Consultant, JobType Type, string Area, string Location,
    Workplace Workplace, decimal PayFrom, decimal PayTo, int? Months, bool? OutsideIr35, DateOnly OpenedOn, DateOnly? ClosedOn, VacancyStatus Status,
    decimal ExpectedFee, bool CanMove, bool CanSubmit, bool CanEdit, string? Description, string? ClosedReason, List<SkillRow> Skills, string Version, List<CardRow> Cards);
public record SkillRow(int Id, string Name);
public record MatchRow(int Id, string Name, string JobTitle, string Location, DateOnly? AvailableFrom, int Live, List<string> Matching, bool SameTitle, bool Near, int Score);
public enum VacancySort { Newest, Oldest, MostCandidates }
/// <summary>What the list, the numbers above it and the Excel file have in common. The status is separate, because the numbers count every status.</summary>
public record VacancyFilter(JobType? Type, string? Area, int? Consultant, string? Q, DateOnly? From, DateOnly? To);
public record VacancyCounts(int Open, int Filled, int Closed);
public record NewVacancy(string? Title, int ClientId, int? ConsultantId, JobType Type, string? Area, string? Location, Workplace Workplace, decimal PayFrom, decimal PayTo, int? Months, bool? OutsideIr35, string? Description, int[]? SkillIds, string? Version);
public record CloseRequest(string? Reason);
public record NewSubmission(int CandidateId);
public record MoveRequest(Stage Stage, decimal? AgreedPay, DateOnly? StartsOn, string? Version);

public static class Vacancies
{
    private const int PageSize = 10;

    public static void MapVacancies(this IEndpointRouteBuilder api)
    {
        api.MapGet("/vacancies", async (AppDbContext db, [AsParameters] VacancyFilter filter, VacancyStatus? status, VacancySort sort = VacancySort.Newest, int page = 1) =>
        {
            var query = Filtered(db, filter, status);
            page = Math.Clamp(page, 1, 100_000);
            var items = await Rows(Sorted(query, sort).Skip((page - 1) * PageSize).Take(PageSize)).ToListAsync();
            return new Page<VacancyRow>(items, await query.CountAsync(), page, PageSize);
        });

        api.MapGet("/vacancies/counts", async (AppDbContext db, [AsParameters] VacancyFilter filter) =>
        {
            var counts = await Filtered(db, filter, null).GroupBy(x => x.Status).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Key, x => x.Count);
            return new VacancyCounts(counts.GetValueOrDefault(VacancyStatus.Open), counts.GetValueOrDefault(VacancyStatus.Filled), counts.GetValueOrDefault(VacancyStatus.Closed));
        });

        api.MapGet("/vacancies/excel", async (AppDbContext db, [AsParameters] VacancyFilter filter, VacancyStatus? status, TimeProvider clock, VacancySort sort = VacancySort.Newest) =>
        {
            var rows = await Rows(Sorted(Filtered(db, filter, status), sort)).ToListAsync();
            var file = ExcelFile.Write(("Vacancies", ["Reference", "Job title", "Client", "Consultant", "Type", "Area", "Location", "Workplace", "Pay from (GBP)", "Pay to (GBP)", "Opened", "Status", "Candidates"],
                rows.Select(x => new object?[] { x.Reference, x.Title, x.Client, x.Consultant, x.Type.ToString(), x.Area, x.Location, x.Workplace.ToString(), x.PayFrom, x.PayTo, x.OpenedOn, x.Status.ToString(), x.Candidates })));
            return Results.File(file, ExcelFile.ContentType, $"vacancies_{clock.Today():yyyy-MM-dd}.xlsx");
        });

        api.MapGet("/vacancies/{id:int}", async (int id, AppDbContext db, ClaimsPrincipal me) =>
        {
            var v = await db.Vacancies.AsNoTracking().Include(x => x.Client).Include(x => x.Consultant)
                .Include(x => x.Skills).Include(x => x.Submissions).ThenInclude(x => x.Candidate)
                .Include(x => x.Submissions).ThenInclude(x => x.Interviews.Where(i => i.Status == InterviewStatus.Planned)).AsSplitQuery().SingleOrDefaultAsync(x => x.Id == id);
            if (v is null) return Auth.Problem(404, "This vacancy does not exist.");
            var open = v.Status == VacancyStatus.Open;
            return Results.Ok(new VacancyDetail(v.Id, v.Reference, v.Title, v.ClientId, v.Client.Name, v.Client.Industry, v.ConsultantId, $"{v.Consultant.FirstName} {v.Consultant.LastName}", v.Type, v.Area,
                v.Location, v.Workplace, v.PayFrom, v.PayTo, v.Months, v.OutsideIr35, v.OpenedOn, v.ClosedOn, v.Status, Fees.For(v.Type, (v.PayFrom + v.PayTo) / 2, v.Months),
                open && MayMove(me, v), open && MaySubmit(me, v), MayMove(me, v), v.Description, v.ClosedReason,
                [.. v.Skills.OrderBy(x => x.Name).Select(x => new SkillRow(x.Id, x.Name))], Convert.ToBase64String(v.Version),
                [.. v.Submissions.OrderByDescending(x => x.ChangedOn).ThenBy(x => x.Id).Select(x => new CardRow(x.Id, x.CandidateId, $"{x.Candidate.FirstName} {x.Candidate.LastName}",
                    x.Candidate.JobTitle, x.Candidate.Location, x.Stage, x.ChangedOn, x.AgreedPay, x.Fee, x.StartsOn,
                    x.Interviews.OrderBy(i => i.StartsAtUtc).FirstOrDefault()?.StartsAtUtc, Convert.ToBase64String(x.Version)))]));
        });

        api.MapPost("/vacancies", async (NewVacancy r, AppDbContext db, ClaimsPrincipal me, TimeProvider clock) =>
        {
            var errors = await CheckAsync(r, db);
            if (errors.Count > 0) return Auth.Problem(400, string.Join(" ", errors));
            // Consultants add work for themselves; directors and operations may choose the consultant.
            var owner = me.IsInRole(nameof(Role.Consultant)) ? me.UserId() : r.ConsultantId ?? 0;
            if (!await db.Users.AnyAsync(x => x.Id == owner && x.IsActive && x.Role == Role.Consultant)) return Auth.Problem(400, "Choose a consultant.");

            var vacancy = new Vacancy { Reference = "NEW-" + Guid.NewGuid().ToString("N")[..12], Title = "", Area = "", Location = "", OpenedOn = clock.Today(), Status = VacancyStatus.Open };
            await ApplyAsync(vacancy, r, owner, db);
            // The final reference uses the number the database gives out, so two people can never get the same one.
            await using var transaction = await db.Database.BeginTransactionAsync();
            db.Add(vacancy);
            await db.SaveChangesAsync();
            vacancy.Reference = $"INT-{1000 + vacancy.Id}";
            db.Log(me, "Vacancy", vacancy.Id, $"Opened {vacancy.Reference}, {vacancy.Title}");
            await db.SaveChangesAsync();
            await transaction.CommitAsync();
            return Results.Created($"/api/vacancies/{vacancy.Id}", new { vacancy.Id });
        }).RequireAuthorization(p => p.RequireRole(nameof(Role.Director), nameof(Role.Operations), nameof(Role.Consultant)));

        api.MapPut("/vacancies/{id:int}", async (int id, NewVacancy r, AppDbContext db, ClaimsPrincipal me) =>
        {
            var v = await db.Vacancies.Include(x => x.Skills).SingleOrDefaultAsync(x => x.Id == id);
            if (v is null) return Auth.Problem(404, "This vacancy does not exist.");
            if (!MayMove(me, v)) return Auth.Problem(403, "This vacancy belongs to another consultant.");
            if (v.Status != VacancyStatus.Open) return Auth.Problem(409, "Only an open vacancy can be changed.");
            if (r.Version != Convert.ToBase64String(v.Version)) return Auth.Problem(409, "Somebody else changed this vacancy just now. Open it again to see the newest version.");
            var errors = await CheckAsync(r, db);
            if (errors.Count > 0) return Auth.Problem(400, string.Join(" ", errors));
            var owner = me.IsManager() ? r.ConsultantId ?? v.ConsultantId : v.ConsultantId;
            if (owner != v.ConsultantId && !await db.Users.AnyAsync(x => x.Id == owner && x.IsActive && x.Role == Role.Consultant)) return Auth.Problem(400, "Choose a consultant.");
            await ApplyAsync(v, r, owner, db);
            db.Log(me, "Vacancy", id, $"Changed {v.Reference}, {v.Title}");
            try { await db.SaveChangesAsync(); }
            catch (DbUpdateConcurrencyException) { return Auth.Problem(409, "Somebody else changed this vacancy just now. Open it again to see the newest version."); }
            return Results.NoContent();
        });

        api.MapPost("/vacancies/{id:int}/close", async (int id, CloseRequest r, AppDbContext db, ClaimsPrincipal me, TimeProvider clock) =>
        {
            if (r.Reason?.Trim() is not { Length: >= 3 and <= 200 } reason) return Auth.Problem(400, "Enter a reason of 3 to 200 characters.");
            var v = await db.Vacancies.Include(x => x.Submissions).SingleOrDefaultAsync(x => x.Id == id);
            if (v is null) return Auth.Problem(404, "This vacancy does not exist.");
            if (!MayMove(me, v)) return Auth.Problem(403, "This vacancy belongs to another consultant.");
            if (Pipeline.Close(v, reason, clock.Today()) is { } error) return Auth.Problem(409, error);
            await CancelInterviewsAsync(v, db);
            db.Log(me, "Vacancy", id, $"Closed {v.Reference}: {reason}");
            try { await db.SaveChangesAsync(); }
            catch (DbUpdateConcurrencyException) { return Auth.Problem(409, "Somebody else changed this vacancy just now. Please look again."); }
            return Results.NoContent();
        });

        api.MapPost("/vacancies/{id:int}/reopen", async (int id, AppDbContext db, ClaimsPrincipal me) =>
        {
            var v = await db.Vacancies.SingleOrDefaultAsync(x => x.Id == id);
            if (v is null) return Auth.Problem(404, "This vacancy does not exist.");
            if (!MayMove(me, v)) return Auth.Problem(403, "This vacancy belongs to another consultant.");
            if (v.Status != VacancyStatus.Closed) return Auth.Problem(409, "Only a closed vacancy can be opened again.");
            (v.Status, v.ClosedOn, v.ClosedReason) = (VacancyStatus.Open, null, null);
            db.Log(me, "Vacancy", id, $"Opened {v.Reference} again");
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        // Most points for the skills, then for the same job title and for the place. SQL Server does the counting, so it stays fast with many people.
        api.MapGet("/vacancies/{id:int}/matches", async (int id, AppDbContext db) =>
        {
            var v = await db.Vacancies.AsNoTracking().Include(x => x.Skills).SingleOrDefaultAsync(x => x.Id == id);
            if (v is null) return Auth.Problem(404, "This vacancy does not exist.");
            var wanted = v.Skills.Select(x => x.Id).ToArray();
            if (wanted.Length == 0) return Results.Ok(Array.Empty<MatchRow>());
            var remote = v.Workplace == Workplace.Remote;
            return Results.Ok(await db.Candidates
                .Where(c => c.ErasedOn == null && c.Skills.Any(s => wanted.Contains(s.Id)) && !db.Submissions.Any(s => s.CandidateId == c.Id && (s.VacancyId == id || s.Stage == Stage.Placed)))
                .Select(c => new
                {
                    c, Hits = c.Skills.Count(s => wanted.Contains(s.Id)), SameTitle = c.JobTitle == v.Title, Near = remote || c.Location == v.Location,
                    Live = db.Submissions.Count(s => s.CandidateId == c.Id && Pipeline.Live.Contains(s.Stage)),
                })
                .Select(x => new { x.c, x.SameTitle, x.Near, x.Live, Score = x.Hits * 70 / wanted.Length + (x.SameTitle ? 20 : 0) + (x.Near ? 10 : 0) })
                .OrderByDescending(x => x.Score).ThenBy(x => x.Live).ThenBy(x => x.c.Id).Take(12)
                .Select(x => new MatchRow(x.c.Id, x.c.FirstName + " " + x.c.LastName, x.c.JobTitle, x.c.Location, x.c.AvailableFrom, x.Live,
                    x.c.Skills.Where(s => wanted.Contains(s.Id)).Select(s => s.Name).ToList(), x.SameTitle, x.Near, x.Score)).ToListAsync());
        });

        api.MapPost("/vacancies/{id:int}/submissions", async (int id, NewSubmission r, AppDbContext db, ClaimsPrincipal me, TimeProvider clock) =>
        {
            var v = await db.Vacancies.SingleOrDefaultAsync(x => x.Id == id);
            if (v is null) return Auth.Problem(404, "This vacancy does not exist.");
            if (!MaySubmit(me, v)) return Auth.Problem(403, "This vacancy belongs to another consultant.");
            if (v.Status != VacancyStatus.Open) return Auth.Problem(409, "This vacancy is no longer open.");
            if (await db.Candidates.Where(x => x.Id == r.CandidateId && x.ErasedOn == null).Select(x => x.FirstName + " " + x.LastName).SingleOrDefaultAsync() is not { } name) return Auth.Problem(400, "Choose a candidate.");
            if (await db.Submissions.AnyAsync(x => x.VacancyId == id && x.CandidateId == r.CandidateId)) return Auth.Problem(409, "This candidate is already on this vacancy.");
            db.Add(new Submission { VacancyId = id, CandidateId = r.CandidateId, Stage = Stage.Submitted, SubmittedOn = clock.Today(), ChangedOn = clock.Today() });
            db.Log(me, "Vacancy", id, $"Put {name} forward for {v.Reference}");
            try { await db.SaveChangesAsync(); }
            catch (DbUpdateException) { return Auth.Problem(409, "This candidate is already on this vacancy."); }
            return Results.NoContent();
        });

        api.MapPost("/submissions/{id:int}/move", async (int id, MoveRequest r, AppDbContext db, ClaimsPrincipal me, TimeProvider clock) =>
        {
            var vacancy = await db.Vacancies.Include(x => x.Client).Include(x => x.Submissions).ThenInclude(x => x.Candidate).SingleOrDefaultAsync(x => x.Submissions.Any(s => s.Id == id));
            if (vacancy is null) return Auth.Problem(404, "This candidate is not on a vacancy any more.");
            if (!MayMove(me, vacancy)) return Auth.Problem(403, "Only the consultant of this vacancy, operations or a director can do this.");

            var submission = vacancy.Submissions.Single(x => x.Id == id);
            const string changed = "Somebody else changed this candidate just now. The page has been refreshed, please look again.";
            if (r.Version != Convert.ToBase64String(submission.Version)) return Auth.Problem(409, changed);
            if (Pipeline.Move(vacancy, submission, r.Stage, r.AgreedPay, clock.Today(), r.StartsOn) is { } error) return Auth.Problem(400, error);
            if (r.Stage == Stage.Placed) db.AddRange(Billing.Plan(vacancy, submission, vacancy.Client.PaymentDays));
            await CancelInterviewsAsync(vacancy, db);
            db.Log(me, "Vacancy", vacancy.Id, $"Moved {submission.Candidate.FirstName} {submission.Candidate.LastName} to {r.Stage} for {vacancy.Reference}");
            try { await db.SaveChangesAsync(); }
            catch (DbUpdateException) { return Auth.Problem(409, changed); }
            return Results.NoContent();
        });
    }

    /// <summary>Nobody waits for an interview after the job is gone or the candidate is out. The submissions must be loaded.</summary>
    private static async Task CancelInterviewsAsync(Vacancy vacancy, AppDbContext db)
    {
        var over = vacancy.Submissions.Where(x => !Pipeline.Live.Contains(x.Stage)).Select(x => x.Id).ToArray();
        foreach (var x in await db.Interviews.Where(x => x.Status == InterviewStatus.Planned && over.Contains(x.SubmissionId)).ToListAsync()) x.Status = InterviewStatus.Cancelled;
    }

    private static async Task ApplyAsync(Vacancy v, NewVacancy r, int owner, AppDbContext db)
    {
        var contract = r.Type == JobType.Contract;
        (v.Title, v.ClientId, v.ConsultantId, v.Type, v.Area, v.Location) = (r.Title!.Trim(), r.ClientId, owner, r.Type, r.Area!, r.Location!.Trim());
        (v.Workplace, v.PayFrom, v.PayTo, v.Months, v.OutsideIr35) = (r.Workplace, r.PayFrom, r.PayTo, contract ? r.Months : null, contract ? r.OutsideIr35 ?? false : null);
        v.Description = r.Description.OrNull();
        await db.SetSkillsAsync(v.Skills, r.SkillIds);
    }

    private static IQueryable<Vacancy> Filtered(AppDbContext db, VacancyFilter f, VacancyStatus? status)
    {
        var query = db.Vacancies.AsQueryable();
        if (status is not null) query = query.Where(x => x.Status == status);
        if (f.Type is not null) query = query.Where(x => x.Type == f.Type);
        if (!string.IsNullOrEmpty(f.Area)) query = query.Where(x => x.Area == f.Area);
        if (f.Consultant is not null) query = query.Where(x => x.ConsultantId == f.Consultant);
        if (f.From is not null) query = query.Where(x => x.OpenedOn >= f.From);
        if (f.To is not null) query = query.Where(x => x.OpenedOn <= f.To);
        if (f.Q?.Trim() is { Length: > 0 } text) query = query.Where(x => x.Title.Contains(text) || x.Client.Name.Contains(text) || x.Reference.Contains(text));
        return query;
    }

    private static IQueryable<Vacancy> Sorted(IQueryable<Vacancy> query, VacancySort sort) => sort switch
    {
        VacancySort.Oldest => query.OrderBy(x => x.OpenedOn).ThenBy(x => x.Id),
        VacancySort.MostCandidates => query.OrderByDescending(x => x.Submissions.Count).ThenByDescending(x => x.Id),
        _ => query.OrderByDescending(x => x.OpenedOn).ThenByDescending(x => x.Id),
    };

    private static IQueryable<VacancyRow> Rows(IQueryable<Vacancy> query) =>
        query.Select(x => new VacancyRow(x.Id, x.Reference, x.Title, x.Client.Name, x.Consultant.FirstName + " " + x.Consultant.LastName, x.Type, x.Area, x.Location,
            x.Workplace, x.PayFrom, x.PayTo, x.OpenedOn, x.Status, x.Submissions.Count));

    public static bool MayMove(ClaimsPrincipal me, Vacancy v) => me.IsManager() || (me.IsInRole(nameof(Role.Consultant)) && v.ConsultantId == me.UserId());

    private static bool MaySubmit(ClaimsPrincipal me, Vacancy v) => me.IsInRole(nameof(Role.Resourcer)) || MayMove(me, v);

    private static async Task<List<string>> CheckAsync(NewVacancy r, AppDbContext db)
    {
        var errors = new List<string>();
        if (r.Title?.Trim() is not { Length: >= 3 and <= 120 }) errors.Add("Enter a title of 3 to 120 characters.");
        if (r.Location?.Trim() is not { Length: >= 2 and <= 60 }) errors.Add("Enter a location.");
        if (r.Description?.Length > 4000) errors.Add("The description is longer than 4,000 characters.");
        if (!Areas.All.Contains(r.Area)) errors.Add("Choose an area.");
        if (!Enum.IsDefined(r.Type) || !Enum.IsDefined(r.Workplace)) errors.Add("Choose a type and a workplace.");
        var max = r.Type == JobType.Contract ? 5_000 : 2_000_000;
        if (r.PayFrom <= 0 || r.PayTo < r.PayFrom || r.PayTo > max) errors.Add($"Pay must be above 0, from low to high, and at most {max:N0}.");
        if (r.Type == JobType.Contract && r.Months is not (>= 1 and <= 36)) errors.Add("A contract needs a length of 1 to 36 months.");
        if (!await db.Clients.AnyAsync(x => x.Id == r.ClientId)) errors.Add("Choose a client.");
        return errors;
    }
}
