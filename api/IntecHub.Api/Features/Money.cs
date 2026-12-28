using System.Security.Claims;
using IntecHub.Api.Data;
using IntecHub.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace IntecHub.Api.Features;

public enum PlacementView { Starting, Working, Ending, Finished }
public enum InvoiceView { Draft, Sent, Overdue, Paid }
public record PlacementItem(int Id, int CandidateId, string Candidate, int VacancyId, string Reference, string Title, string Client, string Consultant, JobType Type,
    decimal AgreedPay, decimal Fee, DateOnly PlacedOn, DateOnly StartsOn, DateOnly? EndsOn);
public record PlacementCounts(int Starting, int Working, int Ending, int Finished);
public record InvoiceRow(int Id, string Number, string Client, string Candidate, string Text, decimal Amount, DateOnly IssuedOn, DateOnly DueOn, DateOnly? PaidOn, InvoiceStatus Status, bool Overdue);
public record InvoiceSum(int Count, decimal Amount);
public record InvoiceTotals(InvoiceSum Draft, InvoiceSum Sent, InvoiceSum Overdue, InvoiceSum Paid);
public record InvoiceDetail(int Id, string Number, int ClientId, string Client, string? ClientLocation, int VacancyId, string Reference, string Title, string Candidate, string Consultant, string Text,
    decimal Amount, decimal Vat, decimal Total, DateOnly IssuedOn, DateOnly DueOn, DateOnly? PaidOn, InvoiceStatus Status, bool Overdue, bool CanEdit);

/// <summary>What happens after a placement: people start, contracts end, invoices go out and get paid.</summary>
public static class Money
{
    public static void MapMoney(this IEndpointRouteBuilder api)
    {
        api.MapGet("/placements", async (AppDbContext db, TimeProvider clock, PlacementView? view, int? consultant, string? q, int page = 1) =>
            await In(Placed(db, consultant, q), view, clock.Today()).OrderByDescending(x => x.StartsOn).ThenByDescending(x => x.Id)
                .Select(x => new PlacementItem(x.Id, x.CandidateId, x.Candidate.FirstName + " " + x.Candidate.LastName, x.VacancyId, x.Vacancy.Reference, x.Vacancy.Title, x.Vacancy.Client.Name,
                    x.Vacancy.Consultant.FirstName + " " + x.Vacancy.Consultant.LastName, x.Vacancy.Type, x.AgreedPay!.Value, x.Fee!.Value, x.PlacedOn!.Value, x.StartsOn!.Value, x.EndsOn)).PageAsync(page));

        api.MapGet("/placements/counts", async (AppDbContext db, TimeProvider clock, int? consultant, string? q) =>
        {
            async Task<int> Count(PlacementView v) => await In(Placed(db, consultant, q), v, clock.Today()).CountAsync();
            return new PlacementCounts(await Count(PlacementView.Starting), await Count(PlacementView.Working), await Count(PlacementView.Ending), await Count(PlacementView.Finished));
        });

        // Consultants see the invoices of their own placements. Only managers send them and mark them as paid.
        var invoices = api.MapGroup("/invoices").RequireAuthorization(p => p.RequireRole(nameof(Role.Director), nameof(Role.Operations), nameof(Role.Consultant)));

        invoices.MapGet("", async (AppDbContext db, ClaimsPrincipal me, TimeProvider clock, InvoiceView? view, string? q, int page = 1) =>
        {
            var today = clock.Today();
            var query = In(Seen(db, me, q), view, today);
            // What needs work comes first: late payments, then payments on the way, then the next drafts. Paid ones last, the newest first.
            query = query.OrderBy(x => x.Status == InvoiceStatus.Sent ? 0 : x.Status == InvoiceStatus.Draft ? 1 : 2)
                .ThenBy(x => x.Status == InvoiceStatus.Paid ? null : (DateOnly?)x.DueOn).ThenByDescending(x => x.IssuedOn).ThenBy(x => x.Id);
            return await Rows(query, today).PageAsync(page);
        });

        invoices.MapGet("/totals", async (AppDbContext db, ClaimsPrincipal me, TimeProvider clock, string? q) =>
        {
            async Task<InvoiceSum> Sum(InvoiceView v) => await In(Seen(db, me, q), v, clock.Today()).GroupBy(_ => 1).Select(g => new InvoiceSum(g.Count(), g.Sum(x => x.Amount))).FirstOrDefaultAsync() ?? new(0, 0);
            return new InvoiceTotals(await Sum(InvoiceView.Draft), await Sum(InvoiceView.Sent), await Sum(InvoiceView.Overdue), await Sum(InvoiceView.Paid));
        });

        invoices.MapGet("/excel", async (AppDbContext db, ClaimsPrincipal me, TimeProvider clock, InvoiceView? view, string? q) =>
        {
            var today = clock.Today();
            var rows = await Rows(In(Seen(db, me, q), view, today).OrderBy(x => x.Id), today).ToListAsync();
            var file = ExcelFile.Write(("Invoices", ["Number", "Client", "Candidate", "For", "Amount before VAT (GBP)", "Issued", "Due", "Paid", "Status"],
                rows.Select(x => new object?[] { x.Number, x.Client, x.Candidate, x.Text, x.Amount, x.IssuedOn, x.DueOn, x.PaidOn, x.Overdue ? "Overdue" : x.Status.ToString() })));
            return Results.File(file, ExcelFile.ContentType, $"invoices_{today:yyyy-MM-dd}.xlsx");
        });

        invoices.MapGet("/{id:int}", async (int id, AppDbContext db, ClaimsPrincipal me, TimeProvider clock) =>
        {
            var x = await Seen(db, me, null).AsNoTracking().Include(x => x.Submission.Candidate).Include(x => x.Submission.Vacancy.Client).Include(x => x.Submission.Vacancy.Consultant).SingleOrDefaultAsync(x => x.Id == id);
            if (x is null) return Auth.Problem(404, "This invoice does not exist.");
            var (s, v) = (x.Submission, x.Submission.Vacancy);
            var vat = decimal.Round(x.Amount * Billing.VatRate, 2, MidpointRounding.AwayFromZero);
            return Results.Ok(new InvoiceDetail(x.Id, x.Number, v.ClientId, v.Client.Name, v.Client.Location, v.Id, v.Reference, v.Title, $"{s.Candidate.FirstName} {s.Candidate.LastName}", $"{v.Consultant.FirstName} {v.Consultant.LastName}",
                x.Text, x.Amount, vat, x.Amount + vat, x.IssuedOn, x.DueOn, x.PaidOn, x.Status, x.Status == InvoiceStatus.Sent && x.DueOn < clock.Today(), me.IsManager()));
        });

        invoices.MapPost("/{id:int}/{step:regex(^(send|pay)$)}", async (int id, string step, AppDbContext db, ClaimsPrincipal me, TimeProvider clock) =>
        {
            if (!me.IsManager()) return Auth.Problem(403, "Only operations or a director can do this.");
            var x = await db.Invoices.Include(x => x.Submission.Vacancy.Client).SingleOrDefaultAsync(x => x.Id == id);
            if (x is null) return Auth.Problem(404, "This invoice does not exist.");
            var error = step == "send" ? Billing.Send(x, x.Submission.Vacancy.Client.PaymentDays, clock.Today()) : Billing.Pay(x, clock.Today());
            if (error is not null) return Auth.Problem(409, error);
            db.Log(me, "Invoice", id, step == "send" ? $"Marked {x.Number} as sent" : $"Marked {x.Number} as paid");
            await db.SaveChangesAsync();
            return Results.NoContent();
        });
    }

    private static IQueryable<Submission> Placed(AppDbContext db, int? consultant, string? q)
    {
        var query = db.Submissions.Where(x => x.Stage == Stage.Placed);
        if (consultant is not null) query = query.Where(x => x.Vacancy.ConsultantId == consultant);
        if (q?.Trim() is { Length: > 0 } text) query = query.Where(x => (x.Candidate.FirstName + " " + x.Candidate.LastName).Contains(text) || x.Vacancy.Title.Contains(text) || x.Vacancy.Client.Name.Contains(text));
        return query;
    }

    /// <summary>A permanent placement has no last day, so it counts as finished for us once the person has started.</summary>
    private static IQueryable<Submission> In(IQueryable<Submission> query, PlacementView? view, DateOnly today) => view switch
    {
        PlacementView.Starting => query.Where(x => x.StartsOn > today),
        PlacementView.Working => query.Where(x => x.StartsOn <= today && x.EndsOn >= today),
        PlacementView.Ending => query.Where(x => x.StartsOn <= today && x.EndsOn >= today && x.EndsOn <= today.AddDays(30)),
        PlacementView.Finished => query.Where(x => x.StartsOn <= today && (x.EndsOn == null || x.EndsOn < today)),
        _ => query,
    };

    private static IQueryable<Invoice> Seen(AppDbContext db, ClaimsPrincipal me, string? q)
    {
        var (all, user) = (me.IsManager(), me.UserId());
        var query = db.Invoices.Where(x => all || x.Submission.Vacancy.ConsultantId == user);
        if (q?.Trim() is { Length: > 0 } text)
            query = query.Where(x => x.Number.Contains(text) || x.Submission.Vacancy.Client.Name.Contains(text) || (x.Submission.Candidate.FirstName + " " + x.Submission.Candidate.LastName).Contains(text));
        return query;
    }

    private static IQueryable<Invoice> In(IQueryable<Invoice> query, InvoiceView? view, DateOnly today) => view switch
    {
        InvoiceView.Draft => query.Where(x => x.Status == InvoiceStatus.Draft),
        InvoiceView.Sent => query.Where(x => x.Status == InvoiceStatus.Sent && x.DueOn >= today),
        InvoiceView.Overdue => query.Where(x => x.Status == InvoiceStatus.Sent && x.DueOn < today),
        InvoiceView.Paid => query.Where(x => x.Status == InvoiceStatus.Paid),
        _ => query,
    };

    private static IQueryable<InvoiceRow> Rows(IQueryable<Invoice> query, DateOnly today) => query.Select(x => new InvoiceRow(x.Id, x.Number, x.Submission.Vacancy.Client.Name,
        x.Submission.Candidate.FirstName + " " + x.Submission.Candidate.LastName, x.Text, x.Amount, x.IssuedOn, x.DueOn, x.PaidOn, x.Status, x.Status == InvoiceStatus.Sent && x.DueOn < today));
}
