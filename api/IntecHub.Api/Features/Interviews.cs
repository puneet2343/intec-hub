using System.Security.Claims;
using IntecHub.Api.Data;
using IntecHub.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace IntecHub.Api.Features;

public record InterviewRow(int Id, DateTime StartsAtUtc, int Minutes, InterviewKind Kind, string? Place, InterviewStatus Status, int? Rating, string? Feedback,
    int CandidateId, string Candidate, int VacancyId, string Reference, string Title, string Client, int ConsultantId, string Consultant, bool CanEdit);
public record InterviewInput(DateOnly Day, TimeOnly Time, int Minutes, InterviewKind Kind, string? Place);
public record InterviewResult(int Rating, string? Feedback);
public record PipelineCard(int Id, int CandidateId, string Name, string JobTitle, int VacancyId, string Reference, string Title, string Client, string Consultant,
    JobType Type, decimal PayFrom, decimal PayTo, int? Months, Stage Stage, DateOnly ChangedOn, DateTime? InterviewAtUtc, decimal ExpectedFee, bool CanMove, string Version);

public static class Interviews
{
    public static void MapInterviews(this IEndpointRouteBuilder api)
    {
        // Every live candidate on every open vacancy, for the board.
        api.MapGet("/pipeline", async (AppDbContext db, ClaimsPrincipal me, int? consultant) =>
        {
            var rows = await db.Submissions.AsNoTracking().Include(x => x.Candidate).Include(x => x.Vacancy).ThenInclude(x => x.Client).Include(x => x.Vacancy).ThenInclude(x => x.Consultant)
                .Include(x => x.Interviews.Where(i => i.Status == InterviewStatus.Planned)).AsSplitQuery()
                .Where(x => x.Vacancy.Status == VacancyStatus.Open && Pipeline.Live.Contains(x.Stage) && (consultant == null || x.Vacancy.ConsultantId == consultant))
                .OrderBy(x => x.ChangedOn).ThenBy(x => x.Id).Take(500).ToListAsync();
            return rows.Select(x => new PipelineCard(x.Id, x.CandidateId, $"{x.Candidate.FirstName} {x.Candidate.LastName}", x.Candidate.JobTitle, x.VacancyId, x.Vacancy.Reference, x.Vacancy.Title,
                x.Vacancy.Client.Name, $"{x.Vacancy.Consultant.FirstName} {x.Vacancy.Consultant.LastName}", x.Vacancy.Type, x.Vacancy.PayFrom, x.Vacancy.PayTo, x.Vacancy.Months, x.Stage, x.ChangedOn,
                x.Interviews.OrderBy(i => i.StartsAtUtc).FirstOrDefault()?.StartsAtUtc, Fees.For(x.Vacancy.Type, (x.Vacancy.PayFrom + x.Vacancy.PayTo) / 2, x.Vacancy.Months),
                Vacancies.MayMove(me, x.Vacancy), Convert.ToBase64String(x.Version)));
        });

        api.MapGet("/interviews", async (AppDbContext db, ClaimsPrincipal me, DateOnly? from, DateOnly? to, int? consultant, int? vacancy, int? candidate) =>
        {
            if (vacancy is null && candidate is null && (from is null || to is null || to < from || to.Value.DayNumber - from.Value.DayNumber > 62)) return Auth.Problem(400, "Choose a period of at most two months.");
            var query = db.Interviews.AsQueryable();
            if (from is { } f) { var start = f.StartUtc(); query = query.Where(x => x.StartsAtUtc >= start); }
            if (to is { } t) { var end = t.AddDays(1).StartUtc(); query = query.Where(x => x.StartsAtUtc < end); }
            if (consultant is not null) query = query.Where(x => x.Submission.Vacancy.ConsultantId == consultant);
            if (vacancy is not null) query = query.Where(x => x.Submission.VacancyId == vacancy);
            if (candidate is not null) query = query.Where(x => x.Submission.CandidateId == candidate);
            return Results.Ok(await Rows(query, me).ToListAsync());
        });

        // Planning the first interview also moves the candidate from Submitted to Interview.
        api.MapPost("/submissions/{id:int}/interviews", async (int id, InterviewInput r, AppDbContext db, ClaimsPrincipal me, TimeProvider clock) =>
        {
            var vacancy = await db.Vacancies.Include(x => x.Submissions.Where(s => s.Id == id)).ThenInclude(x => x.Candidate).SingleOrDefaultAsync(x => x.Submissions.Any(s => s.Id == id));
            if (vacancy is null) return Auth.Problem(404, "This candidate is not on a vacancy any more.");
            if (!Vacancies.MayMove(me, vacancy)) return Auth.Problem(403, "This vacancy belongs to another consultant.");
            var s = vacancy.Submissions.Single();
            if (vacancy.Status != VacancyStatus.Open || !Pipeline.Live.Contains(s.Stage)) return Auth.Problem(409, "This candidate is no longer in the process.");
            var (start, error) = await CheckAsync(r, s.CandidateId, 0, db, clock);
            if (error is not null) return error;
            if (s.Stage == Stage.Submitted) Pipeline.Move(vacancy, s, Stage.Interview, null, clock.Today());
            db.Add(new Interview { SubmissionId = id, StartsAtUtc = start, Minutes = r.Minutes, Kind = r.Kind, Place = r.Place.OrNull(), Status = InterviewStatus.Planned });
            db.Log(me, "Interview", vacancy.Id, $"Planned an interview with {s.Candidate.FirstName} {s.Candidate.LastName} for {vacancy.Reference}");
            try { await db.SaveChangesAsync(); }
            catch (DbUpdateConcurrencyException) { return Auth.Problem(409, "Somebody else changed this candidate just now. Please look again."); }
            return Results.NoContent();
        });

        api.MapPut("/interviews/{id:int}", async (int id, InterviewInput r, AppDbContext db, ClaimsPrincipal me, TimeProvider clock) =>
        {
            var (x, no) = await FindAsync(id, db, me);
            if (x is null) return no!;
            var (start, error) = await CheckAsync(r, x.Submission.CandidateId, id, db, clock);
            if (error is not null) return error;
            (x.StartsAtUtc, x.Minutes, x.Kind, x.Place) = (start, r.Minutes, r.Kind, r.Place.OrNull());
            db.Log(me, "Interview", x.Submission.VacancyId, $"Moved the interview with {Name(x)}");
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        api.MapPost("/interviews/{id:int}/done", async (int id, InterviewResult r, AppDbContext db, ClaimsPrincipal me, TimeProvider clock) =>
        {
            var (x, no) = await FindAsync(id, db, me);
            if (x is null) return no!;
            if (r.Rating is < 1 or > 5) return Auth.Problem(400, "Choose 1 to 5 stars.");
            if (r.Feedback?.Length > 1000) return Auth.Problem(400, "The feedback is longer than 1,000 characters.");
            if (x.StartsAtUtc > clock.GetUtcNow().UtcDateTime) return Auth.Problem(409, "This interview has not started yet.");
            (x.Status, x.Rating, x.Feedback) = (InterviewStatus.Done, r.Rating, r.Feedback.OrNull());
            db.Log(me, "Interview", x.Submission.VacancyId, $"Saved the result of the interview with {Name(x)}");
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        api.MapPost("/interviews/{id:int}/cancel", async (int id, AppDbContext db, ClaimsPrincipal me) =>
        {
            var (x, no) = await FindAsync(id, db, me);
            if (x is null) return no!;
            x.Status = InterviewStatus.Cancelled;
            db.Log(me, "Interview", x.Submission.VacancyId, $"Cancelled the interview with {Name(x)}");
            await db.SaveChangesAsync();
            return Results.NoContent();
        });
    }

    private static string Name(Interview x) => $"{x.Submission.Candidate.FirstName} {x.Submission.Candidate.LastName}";

    private static IQueryable<InterviewRow> Rows(IQueryable<Interview> query, ClaimsPrincipal me)
    {
        var (all, own) = (me.IsManager(), me.IsInRole(nameof(Role.Consultant)) ? me.UserId() : 0);
        return query.OrderBy(x => x.StartsAtUtc).ThenBy(x => x.Id).Select(x => new InterviewRow(x.Id, x.StartsAtUtc, x.Minutes, x.Kind, x.Place, x.Status, x.Rating, x.Feedback, x.Submission.CandidateId,
            x.Submission.Candidate.FirstName + " " + x.Submission.Candidate.LastName, x.Submission.VacancyId, x.Submission.Vacancy.Reference, x.Submission.Vacancy.Title, x.Submission.Vacancy.Client.Name,
            x.Submission.Vacancy.ConsultantId, x.Submission.Vacancy.Consultant.FirstName + " " + x.Submission.Vacancy.Consultant.LastName,
            x.Status == InterviewStatus.Planned && (all || x.Submission.Vacancy.ConsultantId == own)));
    }

    private static async Task<(Interview? Interview, IResult? No)> FindAsync(int id, AppDbContext db, ClaimsPrincipal me)
    {
        var x = await db.Interviews.Include(i => i.Submission).ThenInclude(s => s.Vacancy).Include(i => i.Submission).ThenInclude(s => s.Candidate).SingleOrDefaultAsync(i => i.Id == id);
        if (x is null) return (null, Auth.Problem(404, "This interview does not exist."));
        if (!Vacancies.MayMove(me, x.Submission.Vacancy)) return (null, Auth.Problem(403, "This vacancy belongs to another consultant."));
        return x.Status == InterviewStatus.Planned ? (x, null) : (null, Auth.Problem(409, "This interview is already finished or cancelled."));
    }

    private static async Task<(DateTime Start, IResult? Error)> CheckAsync(InterviewInput r, int candidate, int except, AppDbContext db, TimeProvider clock)
    {
        if (r.Minutes is < 15 or > 480) return (default, Auth.Problem(400, "An interview takes 15 minutes to 8 hours."));
        if (!Enum.IsDefined(r.Kind)) return (default, Auth.Problem(400, "Choose phone, video or in person."));
        if (r.Place?.Length > 200) return (default, Auth.Problem(400, "The place is longer than 200 characters."));
        var start = Clock.ToUtc(r.Day, r.Time);
        var now = clock.GetUtcNow().UtcDateTime;
        if (start < now || start > now.AddYears(1)) return (default, Auth.Problem(400, "Choose a time in the future, within one year."));
        var end = start.AddMinutes(r.Minutes);
        var clash = await db.Interviews.AnyAsync(x => x.Id != except && x.Status == InterviewStatus.Planned && x.Submission.CandidateId == candidate && x.StartsAtUtc < end && x.StartsAtUtc.AddMinutes(x.Minutes) > start);
        return clash ? (default, Auth.Problem(409, "This candidate already has an interview at that time.")) : (start, null);
    }
}
