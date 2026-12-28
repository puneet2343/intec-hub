using IntecHub.Api.Data;
using IntecHub.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace IntecHub.Api.Features;

public record Totals(decimal Fees, int Placements, int Submissions, int Interviews, decimal? InterviewsPerPlacement, double? DaysToFill);
public record ConsultantRow(int Id, string Name, decimal Fees, int Placements, decimal Target);
public record AmountRow(string Name, decimal Amount, int Count);
public record StageRow(Stage Stage, int Count, decimal Chance);
public record ActivityRow(int VacancyId, string Candidate, string Title, string Client, Stage Stage, DateOnly On);
public record AttentionRow(int VacancyId, string Reference, string Title, string Client, string Consultant, string Reason, int Days);
public record DashboardData(
    Period Period, Totals Now, Totals? Before, decimal Target, decimal Forecast, int OpenVacancies, string TrendUnit, List<ChartPoint> Trend,
    List<ConsultantRow> Consultants, List<AmountRow> Areas, List<AmountRow> Types, List<StageRow> Stages, List<ActivityRow> Recent, List<AttentionRow> Attention);

public class ReportQueries(AppDbContext db)
{
    /// <summary>First and last day with any activity.</summary>
    public async Task<Period?> DataRangeAsync()
    {
        var range = await db.Submissions.GroupBy(_ => 1).Select(g => new { First = g.Min(x => x.SubmittedOn), Last = g.Max(x => x.ChangedOn) }).FirstOrDefaultAsync();
        return range is null ? null : new Period(range.First, range.Last);
    }

    public IQueryable<PlacementRow> Placements(Period p, int? consultant)
    {
        var q = db.Placements.Where(x => x.PlacedOn >= p.From && x.PlacedOn <= p.To);
        return consultant is null ? q : q.Where(x => x.ConsultantId == consultant);
    }

    private IQueryable<Submission> Submissions(int? consultant) =>
        consultant is null ? db.Submissions : db.Submissions.Where(x => x.Vacancy.ConsultantId == consultant);

    public async Task<Totals> TotalsAsync(Period p, int? consultant)
    {
        var placed = await Placements(p, consultant).GroupBy(_ => 1)
            .Select(g => new { Fees = g.Sum(x => x.Fee), Count = g.Count(), Days = g.Average(x => (double)x.DaysToFill) }).FirstOrDefaultAsync();
        var submitted = await Submissions(consultant).CountAsync(x => x.SubmittedOn >= p.From && x.SubmittedOn <= p.To);
        var interviews = await Submissions(consultant).CountAsync(x => x.InterviewOn >= p.From && x.InterviewOn <= p.To);
        return new Totals(placed?.Fees ?? 0, placed?.Count ?? 0, submitted, interviews,
            placed is null ? null : Math.Round((decimal)interviews / placed.Count, 1), placed is null ? null : Math.Round(placed.Days, 1));
    }

    public async Task<List<ConsultantRow>> ConsultantsAsync(Period p, int? consultant)
    {
        var people = await db.Users.Where(x => x.MonthlyTarget > 0 && (consultant == null || x.Id == consultant))
            .Select(x => new { x.Id, Name = x.FirstName + " " + x.LastName, x.MonthlyTarget }).ToListAsync();
        var fees = await Placements(p, consultant).GroupBy(x => x.ConsultantId)
            .Select(g => new { Id = g.Key, Fees = g.Sum(x => x.Fee), Count = g.Count() }).ToDictionaryAsync(x => x.Id);
        return [.. people.Select(x => new ConsultantRow(x.Id, x.Name, fees.GetValueOrDefault(x.Id)?.Fees ?? 0, fees.GetValueOrDefault(x.Id)?.Count ?? 0,
            Math.Round(x.MonthlyTarget * p.Months))).OrderByDescending(x => x.Fees)];
    }

    public async Task<List<AmountRow>> ByAreaAsync(Period p, int? consultant) =>
        [.. (await Placements(p, consultant).GroupBy(x => x.Area).Select(g => new AmountRow(g.Key, g.Sum(x => x.Fee), g.Count())).ToListAsync()).OrderByDescending(x => x.Amount)];

    public async Task<List<AmountRow>> ByTypeAsync(Period p, int? consultant)
    {
        var types = await Placements(p, consultant).GroupBy(x => x.Type).Select(g => new { g.Key, Amount = g.Sum(x => x.Fee), Count = g.Count() }).ToListAsync();
        return [.. types.OrderBy(x => x.Key).Select(x => new AmountRow(x.Key.ToString(), x.Amount, x.Count))];
    }

    public async Task<DashboardData?> DashboardAsync(string? range, int? consultant)
    {
        if (await DataRangeAsync() is not { } data) return null;
        var p = Period.Quick(range, data.From, data.To);

        var now = await TotalsAsync(p, consultant);
        // Only compare when there is data for the whole period before.
        var before = p.Previous().From >= data.From ? await TotalsAsync(p.Previous(), consultant) : null;
        var consultants = await ConsultantsAsync(p, consultant);
        var daily = await Placements(p, consultant).GroupBy(x => x.PlacedOn).Select(g => new DayAmount(g.Key, g.Sum(x => x.Fee))).ToListAsync();

        var live = await Submissions(consultant).Where(x => x.Vacancy.Status == VacancyStatus.Open && Pipeline.Live.Contains(x.Stage))
            .Select(x => new { x.VacancyId, x.Stage, x.ChangedOn, x.Vacancy.Type, x.Vacancy.PayFrom, x.Vacancy.PayTo, x.Vacancy.Months }).ToListAsync();
        // One vacancy earns one fee, so only its furthest candidate counts.
        var forecast = live.GroupBy(x => x.VacancyId).Sum(g => g.Max(x => Fees.Chance(x.Stage) * Fees.For(x.Type, (x.PayFrom + x.PayTo) / 2, x.Months)));

        var recent = await Submissions(consultant).OrderByDescending(x => x.ChangedOn).ThenByDescending(x => x.Id).Take(7)
            .Select(x => new ActivityRow(x.VacancyId, x.Candidate.FirstName + " " + x.Candidate.LastName, x.Vacancy.Title, x.Vacancy.Client.Name, x.Stage, x.ChangedOn)).ToListAsync();

        return new DashboardData(p, now, before, consultants.Sum(x => x.Target), Math.Round(forecast),
            await db.Vacancies.CountAsync(x => x.Status == VacancyStatus.Open && (consultant == null || x.ConsultantId == consultant)),
            Buckets.Unit(p), Buckets.Build(daily, p), consultants, await ByAreaAsync(p, consultant),
            await ByTypeAsync(p, consultant),
            [.. Pipeline.Live.Select(s => new StageRow(s, live.Count(x => x.Stage == s), Fees.Chance(s)))], recent, await AttentionAsync(data.To, consultant));
    }

    /// <summary>Open work that is standing still: offers older than a week, and vacancies older than 21 days with nobody interviewed.</summary>
    private async Task<List<AttentionRow>> AttentionAsync(DateOnly today, int? consultant)
    {
        var open = db.Vacancies.Where(x => x.Status == VacancyStatus.Open && (consultant == null || x.ConsultantId == consultant));
        var (week, threeWeeks) = (today.AddDays(-7), today.AddDays(-21));
        var offers = await Submissions(consultant).Where(s => s.Stage == Stage.Offer && s.ChangedOn < week && s.Vacancy.Status == VacancyStatus.Open)
            .Select(s => new { s.Vacancy.Id, s.Vacancy.Reference, s.Vacancy.Title, Client = s.Vacancy.Client.Name, Consultant = s.Vacancy.Consultant.FirstName, Since = s.ChangedOn }).ToListAsync();
        var quiet = await open.Where(v => v.OpenedOn < threeWeeks && !v.Submissions.Any(s => s.Stage == Stage.Interview || s.Stage == Stage.Offer))
            .Select(v => new { v.Id, v.Reference, v.Title, Client = v.Client.Name, Consultant = v.Consultant.FirstName, Since = v.OpenedOn }).ToListAsync();
        return [.. offers.Select(x => new AttentionRow(x.Id, x.Reference, x.Title, x.Client, x.Consultant, "Offer waiting", today.DayNumber - x.Since.DayNumber))
            .Concat(quiet.Select(x => new AttentionRow(x.Id, x.Reference, x.Title, x.Client, x.Consultant, "Nobody in interview", today.DayNumber - x.Since.DayNumber)))
            .OrderByDescending(x => x.Days).Take(6)];
    }
}
