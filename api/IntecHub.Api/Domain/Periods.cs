using System.Globalization;

namespace IntecHub.Api.Domain;

public record Period(DateOnly From, DateOnly To)
{
    public int Days => To.DayNumber - From.DayNumber + 1;
    /// <summary>The same number of days, directly before this period.</summary>
    public Period Previous() => new(From.AddDays(-Days), From.AddDays(-1));

    /// <summary>Length in months, counting a part of a month by its days. Used for targets.</summary>
    public decimal Months
    {
        get
        {
            decimal months = 0;
            for (var m = new DateOnly(From.Year, From.Month, 1); m <= To; m = m.AddMonths(1))
            {
                var end = m.AddMonths(1).AddDays(-1);
                var first = From > m ? From : m;
                var last = To < end ? To : end;
                months += (decimal)(last.DayNumber - first.DayNumber + 1) / end.Day;
            }
            return months;
        }
    }

    /// <summary>Quick ranges end on the last day with activity, so an old demo is never empty.</summary>
    public static Period Quick(string? name, DateOnly first, DateOnly last)
    {
        var from = name?.ToLowerInvariant() switch
        {
            "30d" => last.AddDays(-29),
            "13w" => last.AddDays(-13 * 7 + 1),
            "year" => new DateOnly(last.Year, 1, 1),
            "all" => first,
            _ => new DateOnly(last.Year, last.Month, 1).AddMonths(-11),
        };
        return new Period(from < first ? first : from, last);
    }
}

public record DayAmount(DateOnly Day, decimal Amount);
public record ChartPoint(string Label, string FullLabel, decimal Value);

public static class Buckets
{
    private static readonly CultureInfo En = CultureInfo.InvariantCulture;

    public static string Unit(Period p) => p.Days switch { <= 45 => "day", <= 130 => "week", _ => "month" };

    public static List<ChartPoint> Build(IEnumerable<DayAmount> days, Period p)
    {
        var byDay = days.ToDictionary(x => x.Day, x => x.Amount);
        var unit = Unit(p);
        var points = new List<ChartPoint>();
        for (var start = p.From; start <= p.To;)
        {
            var end = unit switch { "day" => start, "week" => start.AddDays(6), _ => new DateOnly(start.Year, start.Month, 1).AddMonths(1).AddDays(-1) };
            if (end > p.To) end = p.To;
            decimal sum = 0;
            for (var d = start; d <= end; d = d.AddDays(1)) sum += byDay.GetValueOrDefault(d);
            points.Add(unit switch
            {
                "month" => new(start.ToString(start.Month == 1 ? "MMM yyyy" : "MMM", En), start.ToString("MMMM yyyy", En), sum),
                "week" => new(start.ToString("d MMM", En), $"{start.ToString("d MMM", En)} to {end.ToString("d MMM yyyy", En)}", sum),
                _ => new(start.ToString("d MMM", En), start.ToString("ddd d MMM yyyy", En), sum),
            });
            start = end.AddDays(1);
        }
        return points;
    }
}
