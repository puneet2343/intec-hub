using IntecHub.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace IntecHub.Api.Data;

/// <summary>Made-up details around the made-up work: skills, contacts, interviews, invoices, tasks and notes. Also fills a database from before these tables existed.</summary>
public static class SeedDetails
{
    private static readonly (string Name, string Title)[] ContactList =
    [
        ("Alice Renner", "Head of Technology"), ("Bruno Castell", "HR Manager"), ("Carys Whitlow", "IT Director"), ("Dev Anand", "Talent Partner"), ("Edda Falk", "Engineering Manager"), ("Femi Adler", "HR Business Partner"),
        ("Greta Holm", "Head of Data"), ("Hugo Lark", "Recruitment Manager"), ("Ines Prado", "Delivery Manager"), ("Joel Stern", "People Partner"), ("Keira Moss", "Chief Information Officer"), ("Luca Brand", "Hiring Manager"),
    ];
    private static readonly string[] GoodFeedback = ["Clear answers and strong examples. The client wants to continue.", "Very good technical part. Asked useful questions about the team.", "Good fit for the role. A little short on leadership examples.", "The client liked the practical task. Salary fits the budget."];
    private static readonly string[] WeakFeedback = ["Not enough hands-on experience for this role.", "Good person, but the client needs more depth.", "Notice period is too long for this project.", "Answers stayed general. The client decided against it."];
    private static readonly string[] ClosedReasons = ["Client filled the role internally", "Budget was stopped", "Client went with another agency", "Role changed, new vacancy to follow"];

    public static async Task AddAsync(AppDbContext db, DateOnly today)
    {
        var random = new Random(2026);
        var skills = SkillList.ByArea.SelectMany(a => a.Value.Select(name => new Skill { Name = name, Area = a.Key })).ToList();
        db.Skills.AddRange(skills);
        var byArea = skills.GroupBy(x => x.Area).ToDictionary(g => g.Key, g => g.ToArray());

        var clients = await db.Clients.OrderBy(x => x.Id).ToListAsync();
        foreach (var (client, i) in clients.Select((x, i) => (x, i)))
        {
            client.Location = i % 3 == 0 ? "Maidstone" : i % 3 == 1 ? "London" : "Reading";
            client.Website = $"https://{Slug(client.Name)}.example.com";
            client.PaymentDays = i % 4 == 0 ? 14 : 30;
            for (var n = 0; n < 2; n++)
            {
                var (name, title) = ContactList[(i * 2 + n) % ContactList.Length];
                client.Contacts.Add(new Contact { Name = name, JobTitle = title, Email = $"{Slug(name)}@{Slug(client.Name)}.example.com", Phone = $"020 7946 {i * 2 + n:0000}" });
            }
        }

        var candidates = await db.Candidates.OrderBy(x => x.Id).ToListAsync();
        foreach (var (c, i) in candidates.Select((x, i) => (x, i)))
        {
            // 07700 900000 to 900999 is reserved for films and examples, so nobody is ever called.
            // Some gaps are left on purpose: the data quality page needs something to find.
            c.Phone = random.NextDouble() < 0.08 ? null : $"07700 900{i % 1000:000}";
            c.AvailableFrom = random.NextDouble() < 0.12 ? null : today.AddDays(random.Next(-20, 60));
            if (random.NextDouble() < 0.06) continue;
            var years = random.Next(2, 16);
            c.Summary = $"{c.JobTitle} with {years} years of experience, based in {c.Location}.";
            c.Skills.AddRange(Some(random, byArea[c.Area], random.Next(3, 6)));
            if (random.NextDouble() < 0.3) c.Skills.AddRange(Some(random, byArea[SeedData.Pick(random, Areas.All.Where(a => a != c.Area).ToArray())], 1));
        }

        // Three people who registered twice, for the data quality page.
        foreach (var c in candidates.Where(x => x.Phone != null && x.Skills.Count > 0).Skip(40).Take(3))
            db.Candidates.Add(new Candidate { FirstName = c.FirstName, LastName = c.LastName, Email = $"{c.FirstName}{c.LastName}@mail.example.com".ToLowerInvariant(), Phone = c.Phone, JobTitle = c.JobTitle, Area = c.Area, Location = c.Location, CreatedOn = today.AddDays(-random.Next(2, 9)), AvailableFrom = c.AvailableFrom, Skills = [.. c.Skills.Take(2)] });

        var vacancies = await db.Vacancies.Include(x => x.Submissions).ThenInclude(x => x.Candidate).Include(x => x.Client).AsSplitQuery().OrderBy(x => x.Id).ToListAsync();
        foreach (var v in vacancies)
        {
            v.Skills.AddRange(Some(random, byArea[v.Area], random.Next(3, 5)));
            v.Description = $"{v.Client.Name} is looking for a {v.Title} in {v.Location}. The person joins a team that is growing, and works with {string.Join(", ", v.Skills.Select(x => x.Name))}.";
            if (v.Status == VacancyStatus.Closed) v.ClosedReason = SeedData.Pick(random, ClosedReasons);
            foreach (var s in v.Submissions)
            {
                AddInterview(random, s, today);
                if (s.Stage == Stage.Placed) AddInvoices(random, v, s, today);
            }
        }
        await AddTasksAndNotesAsync(db, random, vacancies, clients, today);
        await db.SaveChangesAsync();
    }

    private static void AddInterview(Random random, Submission s, DateOnly today)
    {
        if (s.InterviewOn is not { } since) return;
        var kind = (InterviewKind)random.Next(3);
        Interview New(DateOnly day, InterviewStatus status) => new()
        {
            StartsAtUtc = Clock.ToUtc(status == InterviewStatus.Done ? WeekdayBefore(day) : Weekday(day), new TimeOnly(random.Next(9, 17), random.Next(2) * 30)), Minutes = random.Next(2) == 0 ? 30 : 60, Kind = kind, Status = status,
            Place = kind switch { InterviewKind.Phone => s.Candidate.Phone, InterviewKind.Video => "https://meet.example.com/intec-hub", _ => "Client office" },
        };
        if (s.Stage == Stage.Interview)
        {
            // Still waiting: most have a date, a few still need one.
            if (random.NextDouble() < 0.85) s.Interviews.Add(New(today.AddDays(random.Next(0, 12)), InterviewStatus.Planned));
            return;
        }
        var done = New(since, InterviewStatus.Done);
        var good = s.Stage is Stage.Offer or Stage.Placed;
        (done.Rating, done.Feedback) = (good ? random.Next(4, 6) : random.Next(1, 4), SeedData.Pick(random, good ? GoodFeedback : WeakFeedback));
        s.Interviews.Add(done);
    }

    private static void AddInvoices(Random random, Vacancy v, Submission s, DateOnly today)
    {
        s.StartsOn = Weekday(s.PlacedOn!.Value.AddDays(v.Type == JobType.Contract ? random.Next(3, 15) : random.Next(14, 45)));
        s.EndsOn = v.Months is { } months ? s.StartsOn.Value.AddMonths(months).AddDays(-1) : null;
        foreach (var invoice in Billing.Plan(v, s, v.Client.PaymentDays))
        {
            if (invoice.IssuedOn < today)
            {
                invoice.Status = InvoiceStatus.Sent;
                var paid = invoice.DueOn.AddDays(random.Next(-10, 6));
                // Nearly everybody pays. The rest is what the "overdue" list is for.
                if (paid < today && (invoice.DueOn.AddDays(60) < today || random.NextDouble() < 0.8)) (invoice.Status, invoice.PaidOn) = (InvoiceStatus.Paid, paid < invoice.IssuedOn ? invoice.IssuedOn : paid);
            }
            s.Invoices.Add(invoice);
        }
    }

    private static async Task AddTasksAndNotesAsync(AppDbContext db, Random random, List<Vacancy> vacancies, List<Client> clients, DateOnly today)
    {
        var users = await db.Users.OrderBy(x => x.Id).ToListAsync();
        var open = vacancies.Where(x => x.Status == VacancyStatus.Open).OrderBy(x => x.OpenedOn).ToList();
        foreach (var v in open)
        {
            db.Notes.Add(new Note { Kind = NoteKind.Call, Text = "Went through the role with the hiring manager. Two rounds: technical first, then the team.", AuthorId = v.ConsultantId, AtUtc = Clock.ToUtc(v.OpenedOn, new(10, 30)), VacancyId = v.Id });
            if (random.NextDouble() < 0.5)
                db.Tasks.Add(new WorkTask { Title = SeedData.Pick(random, ["Send a shortlist of three people", "Call the hiring manager for feedback", "Check the pay range with the client", "Agree interview dates"]), DueOn = today.AddDays(random.Next(-3, 8)), AssigneeId = v.ConsultantId, CreatedById = v.ConsultantId, VacancyId = v.Id });
            foreach (var s in v.Submissions.Where(x => x.Stage == Stage.Offer))
                db.Tasks.Add(new WorkTask { Title = $"Follow up the offer with {s.Candidate.FirstName}", DueOn = today.AddDays(random.Next(-1, 4)), AssigneeId = v.ConsultantId, CreatedById = v.ConsultantId, CandidateId = s.CandidateId });
        }
        foreach (var client in clients)
        {
            db.Notes.Add(new Note { Kind = NoteKind.Meeting, Text = "Quarterly review. They are happy with the speed and expect more hiring next quarter.", AuthorId = client.OwnerId, AtUtc = Clock.ToUtc(Weekday(today.AddDays(-random.Next(5, 80))), new(14, 0)), ClientId = client.Id });
            db.Tasks.Add(new WorkTask { Title = "Plan the next review meeting", DueOn = today.AddDays(random.Next(2, 25)), AssigneeId = client.OwnerId, CreatedById = client.OwnerId, ClientId = client.Id });
        }
        foreach (var user in users)
            for (var n = 0; n < 3; n++)
            {
                var day = today.AddDays(-random.Next(1, 12));
                db.Tasks.Add(new WorkTask { Title = SeedData.Pick(random, ["Call two old clients", "Update the vacancy texts", "Send the weekly numbers", "Check new applications"]), DueOn = day, DoneOn = day, AssigneeId = user.Id, CreatedById = user.Id });
            }
        foreach (var user in users.Where(x => x.Role != Role.Consultant))
        {
            var title = user.Role == Role.Resourcer ? "Update missing phone numbers" : user.Role == Role.Operations ? "Check the overdue invoices" : "Read the monthly report";
            db.Tasks.Add(new WorkTask { Title = title, DueOn = today, AssigneeId = user.Id, CreatedById = user.Id });
            db.Tasks.Add(new WorkTask { Title = "Prepare the team meeting", DueOn = today.AddDays(2), AssigneeId = user.Id, CreatedById = user.Id });
        }
    }

    private static List<Skill> Some(Random random, Skill[] all, int count) => [.. all.OrderBy(_ => random.Next()).Take(count)];
    private static DateOnly Weekday(DateOnly d) => d.DayOfWeek switch { DayOfWeek.Saturday => d.AddDays(2), DayOfWeek.Sunday => d.AddDays(1), _ => d };
    private static DateOnly WeekdayBefore(DateOnly d) => d.DayOfWeek switch { DayOfWeek.Saturday => d.AddDays(-1), DayOfWeek.Sunday => d.AddDays(-2), _ => d };
    private static string Slug(string text) => string.Join('-', text.ToLowerInvariant().Split(' ', StringSplitOptions.RemoveEmptyEntries).Where(x => x != "&"));
}
