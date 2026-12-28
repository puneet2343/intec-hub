using IntecHub.Api.Data;
using IntecHub.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace IntecHub.Api.Features;

public class MonthRow
{
    public DateOnly Month { get; set; }
    public int Placements { get; set; }
    public decimal Fees { get; set; }
    public decimal? FeesBefore { get; set; }
    public decimal? ChangePercent => FeesBefore is > 0 ? Math.Round((Fees / FeesBefore.Value - 1) * 100, 1) : null;
}
public record ReportData(Period Period, Period Available, Totals Totals, List<MonthRow> Months, List<ConsultantRow> Consultants, List<AmountRow> Areas, List<AmountRow> Types);

public static class Reports
{
    public static void MapReports(this IEndpointRouteBuilder api)
    {
        api.MapGet("/dashboard", async (ReportQueries queries, string? range, int? consultant) =>
            await queries.DashboardAsync(range, consultant) is { } data ? Results.Ok(data) : Results.NoContent());

        api.MapGet("/reports", async (ReportQueries queries, AppDbContext db, DateOnly? from, DateOnly? to, int? consultant) =>
        {
            var (report, error) = await BuildAsync(queries, db, from, to, consultant);
            return error is null ? Results.Ok(report) : Auth.Problem(400, error);
        });

        api.MapGet("/reports/excel", async (ReportQueries queries, AppDbContext db, DateOnly? from, DateOnly? to, int? consultant) =>
        {
            var (report, error) = await BuildAsync(queries, db, from, to, consultant);
            if (error is not null) return Auth.Problem(400, error);
            var rows = await queries.Placements(report!.Period, consultant).OrderBy(x => x.PlacedOn).ThenBy(x => x.SubmissionId).ToListAsync();
            return Results.File(Excel(report, rows), ExcelFile.ContentType, $"placements_{report.Period.From:yyyy-MM-dd}_{report.Period.To:yyyy-MM-dd}.xlsx");
        });
    }

    private static async Task<(ReportData? Report, string? Error)> BuildAsync(ReportQueries queries, AppDbContext db, DateOnly? from, DateOnly? to, int? consultant)
    {
        if (await queries.DataRangeAsync() is not { } available) return (null, "There is no data yet.");
        var standard = Period.Quick(null, available.From, available.To);
        var p = new Period(from ?? standard.From, to ?? standard.To);
        if (p.From > p.To) return (null, "The start date is after the end date.");
        if (p.Days > 3660) return (null, "Please choose at most 10 years.");

        // Written in SQL because LAG() reads the row before, which is awkward in LINQ. EF sends every {value} as a parameter.
        var months = await db.Database.SqlQuery<MonthRow>($"""
            WITH Monthly AS (
                SELECT DATEFROMPARTS(YEAR(PlacedOn), MONTH(PlacedOn), 1) AS [Month], COUNT(*) AS Placements, SUM(Fee) AS Fees
                FROM vw_Placements
                WHERE PlacedOn BETWEEN {p.From} AND {p.To} AND ({consultant} IS NULL OR ConsultantId = {consultant})
                GROUP BY DATEFROMPARTS(YEAR(PlacedOn), MONTH(PlacedOn), 1)
            )
            SELECT [Month], Placements, Fees, LAG(Fees) OVER (ORDER BY [Month]) AS FeesBefore FROM Monthly
            """).ToListAsync();
        return (new ReportData(p, available, await queries.TotalsAsync(p, consultant), [.. months.OrderByDescending(x => x.Month)],
            await queries.ConsultantsAsync(p, consultant), await queries.ByAreaAsync(p, consultant), await queries.ByTypeAsync(p, consultant)), null);
    }

    private static byte[] Excel(ReportData r, List<PlacementRow> rows) => ExcelFile.Write(
        ("Placements", ["Placed on", "Reference", "Job title", "Type", "Area", "Client", "Consultant", "Candidate", "Agreed pay (GBP)", "Fee (GBP)", "Days to fill"],
            rows.Select(x => new object?[] { x.PlacedOn, x.Reference, x.Title, x.Type.ToString(), x.Area, x.ClientName, x.ConsultantName, x.CandidateName, x.AgreedPay, x.Fee, x.DaysToFill })),
        ("By month", ["Month", "Placements", "Fees (GBP)", "Change (%)"], r.Months.Select(x => new object?[] { x.Month, x.Placements, x.Fees, x.ChangePercent })),
        ("By consultant", ["Consultant", "Placements", "Fees (GBP)", "Target (GBP)"], r.Consultants.Select(x => new object?[] { x.Name, x.Placements, x.Fees, x.Target })),
        ("By area", ["Area", "Placements", "Fees (GBP)"], r.Areas.Select(x => new object?[] { x.Name, x.Count, x.Amount })));
}
