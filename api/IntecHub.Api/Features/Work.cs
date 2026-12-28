using System.Security.Claims;
using IntecHub.Api.Data;
using IntecHub.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace IntecHub.Api.Features;

public enum Subject { Candidate, Vacancy, Client }
public enum TaskView { Overdue, Today, Later, Done }
public record NoteRow(int Id, NoteKind Kind, string Text, string Author, DateTime AtUtc, bool Mine);
public record NoteInput(Subject On, int Id, NoteKind Kind, string? Text);
public record TaskRow(int Id, string Title, DateOnly DueOn, DateOnly? DoneOn, int AssigneeId, string Assignee, string CreatedBy, Subject? On, int? OnId, string? OnName, bool CanEdit);
public record TaskCounts(int Overdue, int Today, int Later, int Done);
public record TaskInput(string? Title, DateOnly DueOn, int? AssigneeId, Subject? On, int? OnId);
public record DoneRequest(bool Done);
public record SearchRow(Subject On, int Id, string Name, string Text);
public record Notice(string Kind, string Title, string Text, Subject? On, int? OnId, DateTime? AtUtc);

/// <summary>The daily work around the vacancies: notes, tasks, search and what needs attention now.</summary>
public static class Work
{
    public static void MapWork(this IEndpointRouteBuilder api)
    {
        MapNotes(api);
        MapTasks(api);

        api.MapGet("/search", async (string? q, AppDbContext db) =>
        {
            if (q?.Trim() is not { Length: >= 2 and <= 80 } text) return Results.Ok(Array.Empty<SearchRow>());
            var people = await db.Candidates.Where(x => x.ErasedOn == null && ((x.FirstName + " " + x.LastName).Contains(text) || x.Email.Contains(text) || x.JobTitle.Contains(text)))
                .OrderBy(x => (x.FirstName + " " + x.LastName).StartsWith(text) ? 0 : 1).ThenBy(x => x.LastName).Take(6).Select(x => new SearchRow(Subject.Candidate, x.Id, x.FirstName + " " + x.LastName, x.JobTitle + ", " + x.Location)).ToListAsync();
            var work = await db.Vacancies.Where(x => x.Title.Contains(text) || x.Reference.Contains(text)).OrderBy(x => x.Status == VacancyStatus.Open ? 0 : 1).ThenByDescending(x => x.OpenedOn).Take(6)
                .Select(x => new { x.Id, x.Title, x.Reference, Client = x.Client.Name, x.Status }).ToListAsync();
            var clients = await db.Clients.Where(x => x.Name.Contains(text) || x.Contacts.Any(c => c.Name.Contains(text))).OrderBy(x => x.Name).Take(4)
                .Select(x => new SearchRow(Subject.Client, x.Id, x.Name, x.Industry)).ToListAsync();
            return Results.Ok(people.Concat(work.Select(x => new SearchRow(Subject.Vacancy, x.Id, x.Title, $"{x.Reference}, {x.Client}, {x.Status.ToString().ToLowerInvariant()}"))).Concat(clients));
        });

        api.MapGet("/notices", async (AppDbContext db, ClaimsPrincipal me, TimeProvider clock) =>
        {
            var (today, id, all) = (clock.Today(), me.UserId(), me.IsManager());
            var list = new List<Notice>();
            var (now, tomorrow) = (clock.GetUtcNow().UtcDateTime, today.AddDays(1).StartUtc());
            var mine = db.Submissions.Where(x => all || x.Vacancy.ConsultantId == id);

            var interviews = await db.Interviews.Where(x => x.Status == InterviewStatus.Planned && x.StartsAtUtc < tomorrow && mine.Contains(x.Submission)).OrderBy(x => x.StartsAtUtc).Take(20)
                .Select(x => new { x.StartsAtUtc, x.Submission.VacancyId, x.Submission.Vacancy.Title, Name = x.Submission.Candidate.FirstName + " " + x.Submission.Candidate.LastName }).ToListAsync();
            list.AddRange(interviews.Select(x => x.StartsAtUtc > now
                ? new Notice("Interview", $"Interview today with {x.Name}", x.Title, Subject.Vacancy, x.VacancyId, x.StartsAtUtc)
                : new Notice("Result", $"Add the result: {x.Name}", x.Title, Subject.Vacancy, x.VacancyId, x.StartsAtUtc)));

            var tasks = await db.Tasks.Where(x => x.AssigneeId == id && x.DoneOn == null && x.DueOn <= today).OrderBy(x => x.DueOn).Take(20).ToListAsync();
            list.AddRange(tasks.Select(x => new Notice("Task", x.Title, x.DueOn == today ? "Due today" : $"Due since {x.DueOn:d MMM}", null, null, null)));

            var offers = await mine.Where(x => x.Stage == Stage.Offer && x.Vacancy.Status == VacancyStatus.Open && x.ChangedOn < today.AddDays(-7)).OrderBy(x => x.ChangedOn).Take(10)
                .Select(x => new { x.VacancyId, x.ChangedOn, x.Vacancy.Title, Name = x.Candidate.FirstName + " " + x.Candidate.LastName }).ToListAsync();
            list.AddRange(offers.Select(x => new Notice("Offer", $"{x.Name} has not answered the offer", $"{x.Title}, since {x.ChangedOn:d MMM}", Subject.Vacancy, x.VacancyId, null)));

            var ending = await mine.Where(x => x.EndsOn >= today && x.EndsOn <= today.AddDays(14)).OrderBy(x => x.EndsOn).Take(10)
                .Select(x => new { x.VacancyId, x.EndsOn, Client = x.Vacancy.Client.Name, Name = x.Candidate.FirstName + " " + x.Candidate.LastName }).ToListAsync();
            list.AddRange(ending.Select(x => new Notice("Contract", $"The contract of {x.Name} ends {x.EndsOn:d MMM}", $"{x.Client}. Ask for an extension.", Subject.Vacancy, x.VacancyId, null)));

            if (all)
            {
                var late = await db.Invoices.Where(x => x.Status == InvoiceStatus.Sent && x.DueOn < today).GroupBy(_ => 1).Select(g => new { Count = g.Count(), Sum = g.Sum(x => x.Amount) }).FirstOrDefaultAsync();
                if (late is not null) list.Add(new Notice("Invoice", late.Count == 1 ? "1 invoice is overdue" : $"{late.Count} invoices are overdue", $"£{late.Sum:N0} before VAT", null, null, null));
            }
            return list;
        });
    }

    private static void MapNotes(IEndpointRouteBuilder api)
    {
        api.MapGet("/notes", async (Subject on, int id, AppDbContext db, ClaimsPrincipal me) =>
        {
            var user = me.UserId();
            return await About(db.Notes, on, id).OrderByDescending(x => x.AtUtc).ThenByDescending(x => x.Id).Take(100)
                .Select(x => new NoteRow(x.Id, x.Kind, x.Text, x.Author.FirstName + " " + x.Author.LastName, x.AtUtc, x.AuthorId == user)).ToListAsync();
        });

        api.MapPost("/notes", async (NoteInput r, AppDbContext db, ClaimsPrincipal me) =>
        {
            if (r.Text?.Trim() is not { Length: >= 2 and <= 2000 } text) return Auth.Problem(400, "Write 2 to 2,000 characters.");
            if (!Enum.IsDefined(r.Kind) || await NameAsync(r.On, r.Id, db) is null) return Auth.Problem(404, "This record does not exist any more.");
            db.Add(new Note
            {
                Kind = r.Kind, Text = text, AuthorId = me.UserId(), AtUtc = DateTime.UtcNow,
                CandidateId = r.On == Subject.Candidate ? r.Id : null, VacancyId = r.On == Subject.Vacancy ? r.Id : null, ClientId = r.On == Subject.Client ? r.Id : null,
            });
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        api.MapDelete("/notes/{id:int}", async (int id, AppDbContext db, ClaimsPrincipal me) =>
        {
            var user = me.UserId();
            return await db.Notes.Where(x => x.Id == id && x.AuthorId == user).ExecuteDeleteAsync() == 1 ? Results.NoContent() : Auth.Problem(403, "You can only delete your own notes.");
        });
    }

    private static void MapTasks(IEndpointRouteBuilder api)
    {
        api.MapGet("/tasks", async (AppDbContext db, ClaimsPrincipal me, TimeProvider clock, TaskView? view, int? assignee, int page = 1) =>
        {
            var (user, all) = (me.UserId(), me.IsManager());
            var query = In(Of(db, assignee), view, clock.Today());
            query = view == TaskView.Done ? query.OrderByDescending(x => x.DoneOn).ThenByDescending(x => x.Id) : query.OrderBy(x => x.DueOn).ThenBy(x => x.Id);
            return await query.Select(x => new TaskRow(x.Id, x.Title, x.DueOn, x.DoneOn, x.AssigneeId, x.Assignee.FirstName + " " + x.Assignee.LastName, x.CreatedBy.FirstName + " " + x.CreatedBy.LastName,
                x.CandidateId != null ? Subject.Candidate : x.VacancyId != null ? Subject.Vacancy : x.ClientId != null ? Subject.Client : null, x.CandidateId ?? x.VacancyId ?? x.ClientId,
                x.Candidate != null ? x.Candidate.FirstName + " " + x.Candidate.LastName : x.Vacancy != null ? x.Vacancy.Title : x.Client != null ? x.Client.Name : null,
                all || x.AssigneeId == user || x.CreatedById == user)).PageAsync(page, 15);
        });

        api.MapGet("/tasks/counts", async (AppDbContext db, TimeProvider clock, int? assignee) =>
        {
            var today = clock.Today();
            async Task<int> Count(TaskView v) => await In(Of(db, assignee), v, today).CountAsync();
            return new TaskCounts(await Count(TaskView.Overdue), await Count(TaskView.Today), await Count(TaskView.Later), await Count(TaskView.Done));
        });

        api.MapPost("/tasks", async (TaskInput r, AppDbContext db, ClaimsPrincipal me, TimeProvider clock) =>
        {
            if (r.Title?.Trim() is not { Length: >= 3 and <= 160 } title) return Auth.Problem(400, "Enter a title of 3 to 160 characters.");
            if (r.DueOn < clock.Today() || r.DueOn > clock.Today().AddYears(2)) return Auth.Problem(400, "Choose a day from today on.");
            var assignee = r.AssigneeId ?? me.UserId();
            if (!await db.Users.AnyAsync(x => x.Id == assignee && x.IsActive)) return Auth.Problem(400, "Choose a person.");
            if (r.On is { } on && (r.OnId is not { } about || await NameAsync(on, about, db) is null)) return Auth.Problem(404, "This record does not exist any more.");
            db.Add(new WorkTask
            {
                Title = title, DueOn = r.DueOn, AssigneeId = assignee, CreatedById = me.UserId(),
                CandidateId = r.On == Subject.Candidate ? r.OnId : null, VacancyId = r.On == Subject.Vacancy ? r.OnId : null, ClientId = r.On == Subject.Client ? r.OnId : null,
            });
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        api.MapPatch("/tasks/{id:int}", async (int id, DoneRequest r, AppDbContext db, ClaimsPrincipal me, TimeProvider clock) =>
        {
            DateOnly? day = r.Done ? clock.Today() : null;
            return await Mine(db, me, id).ExecuteUpdateAsync(s => s.SetProperty(x => x.DoneOn, day)) == 1 ? Results.NoContent() : Auth.Problem(403, "This task belongs to somebody else.");
        });

        api.MapDelete("/tasks/{id:int}", async (int id, AppDbContext db, ClaimsPrincipal me) =>
            await Mine(db, me, id).ExecuteDeleteAsync() == 1 ? Results.NoContent() : Auth.Problem(403, "This task belongs to somebody else."));
    }

    private static IQueryable<WorkTask> Of(AppDbContext db, int? assignee) => assignee is null ? db.Tasks : db.Tasks.Where(x => x.AssigneeId == assignee);
    private static IQueryable<WorkTask> In(IQueryable<WorkTask> query, TaskView? view, DateOnly today) => view switch
    {
        TaskView.Overdue => query.Where(x => x.DoneOn == null && x.DueOn < today),
        TaskView.Today => query.Where(x => x.DoneOn == null && x.DueOn == today),
        TaskView.Later => query.Where(x => x.DoneOn == null && x.DueOn > today),
        TaskView.Done => query.Where(x => x.DoneOn != null),
        _ => query.Where(x => x.DoneOn == null),
    };
    private static IQueryable<WorkTask> Mine(AppDbContext db, ClaimsPrincipal me, int id)
    {
        var (user, all) = (me.UserId(), me.IsManager());
        return db.Tasks.Where(x => x.Id == id && (all || x.AssigneeId == user || x.CreatedById == user));
    }
    private static IQueryable<Note> About(IQueryable<Note> notes, Subject on, int id) => on switch
    {
        Subject.Candidate => notes.Where(x => x.CandidateId == id),
        Subject.Vacancy => notes.Where(x => x.VacancyId == id),
        _ => notes.Where(x => x.ClientId == id),
    };
    private static async Task<string?> NameAsync(Subject on, int id, AppDbContext db) => on switch
    {
        Subject.Candidate => await db.Candidates.Where(x => x.Id == id && x.ErasedOn == null).Select(x => x.FirstName + " " + x.LastName).SingleOrDefaultAsync(),
        Subject.Vacancy => await db.Vacancies.Where(x => x.Id == id).Select(x => x.Title).SingleOrDefaultAsync(),
        Subject.Client => await db.Clients.Where(x => x.Id == id).Select(x => x.Name).SingleOrDefaultAsync(),
        _ => null,
    };
}
