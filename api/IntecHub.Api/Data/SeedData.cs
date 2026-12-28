using IntecHub.Api.Domain;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace IntecHub.Api.Data;

/// <summary>Adds missing accounts, fills an empty database with two years of made-up work, and adds the details around it.</summary>
public static class SeedData
{
    private static readonly (string First, string Last, string Title, Role Role, decimal Target)[] Team =
    [
        ("Amara", "Cole", "Founder", Role.Director, 0), ("Rohan", "Mistry", "Director", Role.Director, 0),
        ("Elise", "Varga", "Associate Director", Role.Director, 0), ("Tomas", "Reid", "Operations Director", Role.Operations, 0),
        ("Sara", "Lindqvist", "Principal Consultant", Role.Consultant, 54_000), ("Imran", "Qadir", "Senior Consultant", Role.Consultant, 38_000),
        ("Freya", "Holt", "Senior Consultant", Role.Consultant, 38_000), ("Kwame", "Boateng", "Consultant", Role.Consultant, 21_000),
        ("Leila", "Haddad", "Consultant", Role.Consultant, 21_000), ("Jonas", "Pike", "Resourcer", Role.Resourcer, 0),
        ("Priya", "Nair", "Resourcer", Role.Resourcer, 0),
        ("Puneet", "Shukla", "Developer", Role.Director, 0), // the maker of this project, not listed on the sign-in page
    ];

    private static readonly (string Name, string Industry)[] ClientList =
    [
        ("Alderway Bank", "Financial Services"), ("Brightmoor Insurance", "Insurance"), ("Castlebeck Energy", "Energy & Utilities"),
        ("Dunmere Health", "Healthcare"), ("Eastfold Council", "Public Sector"), ("Fernhill Retail", "Retail & E-commerce"),
        ("Greyharbour Shipping", "Shipping"), ("Hollin Pay", "Fintech"), ("Ivybridge Media", "Media & Gaming"),
        ("Juniper Life Sciences", "Life Sciences"), ("Kestrel Telecom", "Telecoms"), ("Larkfield Homes", "Construction"),
        ("Marlow & Finch", "Professional Services"), ("Northmere Manufacturing", "Manufacturing"), ("Oakhurst Software", "Technology"),
        ("Pennygate Capital", "Financial Services"), ("Quillon Games", "Media & Gaming"), ("Ravenscar Engineering", "Engineering"),
    ];

    // Title, yearly pay for a permanent job, daily pay for a contract.
    private static readonly Dictionary<string, (string Title, int Year, int Day)[]> Jobs = new()
    {
        ["AI & Machine Learning"] = [("Machine Learning Engineer", 78_000, 575), ("AI Product Engineer", 74_000, 550), ("MLOps Engineer", 76_000, 560)],
        ["Cloud & DevOps"] = [("DevOps Engineer", 68_000, 500), ("Cloud Architect", 92_000, 650), ("Platform Engineer", 72_000, 525)],
        ["Cybersecurity & Risk"] = [("Information Security Officer", 70_000, 525), ("SOC Analyst", 46_000, 350), ("Penetration Tester", 62_000, 500)],
        ["Data & BI"] = [("Lead Data Engineer", 80_000, 550), ("Power BI Developer", 52_000, 400), ("Data Analyst", 44_000, 325)],
        ["ERP & CRM"] = [("Dynamics 365 Consultant", 66_000, 525), ("Salesforce Developer", 64_000, 500), ("SAP Analyst", 60_000, 500)],
        ["Product & UX"] = [("Product Manager", 72_000, 525), ("UX Designer", 54_000, 425), ("Business Analyst", 52_000, 425)],
        ["Software Engineering"] = [(".NET Developer", 58_000, 450), ("Senior C# Developer", 70_000, 525), ("Front End Developer", 54_000, 425), ("Test Manager", 58_000, 450)],
        ["IT Operations"] = [("Service Desk Manager", 48_000, 350), ("2nd Line Support Engineer", 32_000, 220), ("ITSM Platform Manager", 62_000, 475)],
        ["Emerging Technology"] = [("IoT Engineer", 60_000, 475), ("Robotics Engineer", 64_000, 500)],
    };
    private static readonly (string Title, int Year)[] ExecutiveJobs = [("Chief Technology Officer", 165_000), ("IT Director", 125_000), ("Head of Data", 115_000), ("Chief Information Security Officer", 140_000)];

    private static readonly string[] FirstNames = ["Aaron", "Abigail", "Adeel", "Alina", "Andre", "Anita", "Ben", "Bianca", "Callum", "Chloe", "Daria", "Dylan", "Emeka", "Erin", "Farah", "Felix", "Gemma", "Hassan", "Heidi", "Ibrahim", "Isla", "Jade", "Jakub", "Kavya", "Kieran", "Laura", "Liam", "Maya", "Milo", "Nadia", "Nathan", "Olga", "Oscar", "Paige", "Ravi", "Rosa", "Samir", "Tara", "Umar", "Vera", "Wes", "Yusuf", "Zoe"];
    private static readonly string[] LastNames = ["Abbott", "Ahmed", "Barlow", "Bishop", "Chandra", "Clarke", "Dawson", "Dias", "Egan", "Farrow", "Gill", "Grant", "Hale", "Hussain", "Iqbal", "Jensen", "Kaur", "Keane", "Kowalski", "Lane", "Lowe", "Malik", "Marsh", "Novak", "Okafor", "Osman", "Page", "Patel", "Quinn", "Rao", "Rossi", "Shaw", "Silva", "Stone", "Tran", "Usman", "Vance", "Walsh", "Yates", "Zaman"];
    private static readonly string[] Places = ["London", "London", "London", "Maidstone", "Ashford", "Canterbury", "Reading", "Manchester", "Bristol", "Leeds"];

    // Hiring by calendar month: quiet August and December, busy January and September.
    private static readonly double[] Season = [1.20, 1.10, 1.08, 1.00, 1.00, 0.95, 0.88, 0.72, 1.15, 1.10, 1.02, 0.70];

    public static async Task EnsureSeededAsync(AppDbContext db, DateOnly today)
    {
        await using var transaction = await db.Database.BeginTransactionAsync();

        var hasher = new PasswordHasher<User>();
        var known = await db.Users.Select(x => x.UserName).ToListAsync();
        foreach (var t in Team.Where(t => !known.Contains(t.First.ToLowerInvariant())))
        {
            var user = new User { UserName = t.First.ToLowerInvariant(), FirstName = t.First, LastName = t.Last, JobTitle = t.Title, Role = t.Role, MonthlyTarget = t.Target };
            // Easy on purpose: this is a demo, and nothing in it is real.
            user.PasswordHash = hasher.HashPassword(user, $"{user.UserName}@intec");
            db.Users.Add(user);
        }
        await db.SaveChangesAsync();
        if (!await db.Clients.AnyAsync()) await AddWorkAsync(db, today);
        if (!await db.Skills.AnyAsync()) await SeedDetails.AddAsync(db, today);
        await transaction.CommitAsync();
    }

    private static async Task AddWorkAsync(AppDbContext db, DateOnly today)
    {
        var consultants = await db.Users.Where(x => x.Role == Role.Consultant).OrderBy(x => x.Id).ToListAsync();
        var random = new Random(2016);
        db.Clients.AddRange(ClientList.Select((c, i) => new Client { Name = c.Name, Industry = c.Industry, OwnerId = consultants[i % consultants.Count].Id }));
        db.Candidates.AddRange(BuildCandidates(random, today));
        await db.SaveChangesAsync();

        db.Vacancies.AddRange(BuildVacancies(random, await db.Clients.OrderBy(x => x.Id).ToListAsync(), await db.Candidates.OrderBy(x => x.Id).ToListAsync(), consultants, today));
        await db.SaveChangesAsync();
    }

    private static List<Candidate> BuildCandidates(Random random, DateOnly today)
    {
        var list = new List<Candidate>();
        var used = new HashSet<string>();
        while (list.Count < 640)
        {
            var (first, last) = (Pick(random, FirstNames), Pick(random, LastNames));
            if (!used.Add(first + last)) continue;
            var area = Pick(random, Areas.All);
            list.Add(new Candidate
            {
                FirstName = first, LastName = last, Email = $"{first}.{last}@example.com".ToLowerInvariant(), Area = area,
                JobTitle = Pick(random, Jobs[area]).Title, Location = Pick(random, Places), CreatedOn = today.AddDays(-random.Next(1, 760)),
            });
        }
        return list;
    }

    private static List<Vacancy> BuildVacancies(Random random, List<Client> clients, List<Candidate> candidates, List<User> consultants, DateOnly today)
    {
        var byArea = candidates.GroupBy(x => x.Area).ToDictionary(g => g.Key, g => g.ToArray());
        var weight = consultants.ToDictionary(x => x.Id, x => x.JobTitle.StartsWith("Principal") ? 1.33 : x.JobTitle.StartsWith("Senior") ? 1.08 : 0.75);
        var start = new DateOnly(today.Year, today.Month, 1).AddMonths(-24);
        var list = new List<Vacancy>();
        var number = 1001;

        for (var day = start; day < today; day = day.AddDays(1))
        {
            if (day.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday) continue;
            var month = (day.Year - start.Year) * 12 + day.Month - start.Month;
            foreach (var client in clients)
            {
                if (random.NextDouble() > 0.061 * weight[client.OwnerId] * Season[day.Month - 1] * (1 + 0.012 * month)) continue;

                var kind = random.NextDouble();
                var type = kind < 0.04 ? JobType.Executive : kind < 0.42 ? JobType.Contract : JobType.Permanent;
                var area = Pick(random, Areas.All);
                var job = Pick(random, Jobs[area]);
                var (title, pay) = (job.Title, type == JobType.Contract ? job.Day : job.Year);
                if (type == JobType.Executive) (title, pay) = Pick(random, ExecutiveJobs);
                var step = type == JobType.Contract ? 25 : 1000;
                var from = Math.Round((decimal)(pay * (0.92 + random.NextDouble() * 0.12)) / step) * step;

                var vacancy = new Vacancy
                {
                    Reference = $"INT-{number++}", Title = title, ClientId = client.Id, ConsultantId = client.OwnerId, Type = type, Area = area,
                    Location = Pick(random, Places), Workplace = (Workplace)random.Next(3), PayFrom = from, PayTo = from + step * (type == JobType.Contract ? 2 : 6),
                    Months = type == JobType.Contract ? Pick(random, [3, 3, 6, 6, 12]) : null, OutsideIr35 = type == JobType.Contract ? random.NextDouble() < 0.6 : null,
                    OpenedOn = day, Status = VacancyStatus.Open,
                };
                AddSubmissions(random, vacancy, byArea[area], today);
                list.Add(vacancy);
            }
        }
        return list;
    }

    /// <summary>Plays each vacancy forward day by day until it is filled, closed, or "today" is reached.</summary>
    private static void AddSubmissions(Random random, Vacancy vacancy, Candidate[] pool, DateOnly today)
    {
        var willFill = random.NextDouble() < 0.46;
        var people = pool.OrderBy(_ => random.Next()).Take(random.Next(3, 8)).ToArray();
        var interviews = Math.Min(people.Length, willFill ? random.Next(2, 4) : random.Next(0, 3));

        for (var i = 0; i < people.Length; i++)
        {
            var submitted = vacancy.OpenedOn.AddDays(random.Next(2, 12));
            if (submitted >= today) continue;
            var s = new Submission { Vacancy = vacancy, CandidateId = people[i].Id, Stage = Stage.Submitted, SubmittedOn = submitted, ChangedOn = submitted };
            vacancy.Submissions.Add(s);

            var next = submitted.AddDays(random.Next(4, 14));
            if (i >= interviews) { Step(s, Stage.Rejected, next.AddDays(8), today); continue; }
            if (!Step(s, Stage.Interview, next, today)) continue;
            next = next.AddDays(random.Next(4, 13));
            if (i > 0 || !willFill) { Step(s, Stage.Rejected, next.AddDays(5), today); continue; }
            if (!Step(s, Stage.Offer, next, today)) continue;
            next = next.AddDays(random.Next(2, 9));
            if (next >= today) continue;

            var share = (decimal)random.NextDouble();
            var pay = vacancy.PayFrom + decimal.Round((vacancy.PayTo - vacancy.PayFrom) * share / 5) * 5;
            Pipeline.Move(vacancy, s, Stage.Placed, pay, next);
        }

        if (vacancy.Status == VacancyStatus.Filled)
        {
            // Nobody can be put forward, or still be interviewed, after the job is gone.
            vacancy.Submissions.RemoveAll(x => x.SubmittedOn > vacancy.ClosedOn);
            foreach (var s in vacancy.Submissions.Where(x => x.Stage != Stage.Placed))
            {
                if (s.InterviewOn > vacancy.ClosedOn) s.InterviewOn = null;
                if (s.RejectedOn is null || s.RejectedOn > vacancy.ClosedOn) { s.Stage = Stage.Rejected; s.RejectedOn = s.ChangedOn = vacancy.ClosedOn!.Value; }
            }
        }
        else if (!willFill && vacancy.OpenedOn.AddDays(60) < today)
        {
            vacancy.Status = VacancyStatus.Closed;
            vacancy.ClosedOn = vacancy.OpenedOn.AddDays(60);
        }
    }

    private static bool Step(Submission s, Stage to, DateOnly on, DateOnly today)
    {
        if (on >= today) return false;
        s.Stage = to;
        s.ChangedOn = on;
        if (to == Stage.Interview) s.InterviewOn = on;
        if (to == Stage.Offer) s.OfferOn = on;
        if (to == Stage.Rejected) s.RejectedOn = on;
        return true;
    }

    internal static T Pick<T>(Random random, T[] items) => items[random.Next(items.Length)];
}
