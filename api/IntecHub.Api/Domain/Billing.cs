using IntecHub.Api.Data;

namespace IntecHub.Api.Domain;

/// <summary>Turns the fee of a placement into invoices.</summary>
public static class Billing
{
    public const decimal VatRate = 0.20m;

    /// <summary>
    /// A permanent or executive placement is billed once, on the first working day. A contract is billed at the end of every month
    /// in equal parts. The last part takes the pennies that are left, so the invoices always add up to the fee.
    /// </summary>
    public static List<Invoice> Plan(Vacancy vacancy, Submission placed, int paymentDays)
    {
        var (fee, start) = (placed.Fee!.Value, placed.StartsOn!.Value);
        if (vacancy.Months is not { } months) return [New(fee, "Placement fee", start)];
        var part = decimal.Round(fee / months, 2, MidpointRounding.ToZero);
        return [.. Enumerable.Range(1, months).Select(i => New(i < months ? part : fee - part * (months - 1), $"Contract margin, month {i} of {months}", start.AddMonths(i).AddDays(-1)))];

        Invoice New(decimal amount, string text, DateOnly on) =>
            new() { Submission = placed, Amount = amount, Text = text, IssuedOn = on, DueOn = on.AddDays(paymentDays), Status = InvoiceStatus.Draft };
    }

    public static string? Send(Invoice invoice, int paymentDays, DateOnly today)
    {
        if (invoice.Status != InvoiceStatus.Draft) return "This invoice was already sent.";
        (invoice.Status, invoice.IssuedOn, invoice.DueOn) = (InvoiceStatus.Sent, today, today.AddDays(paymentDays));
        return null;
    }

    public static string? Pay(Invoice invoice, DateOnly today)
    {
        if (invoice.Status != InvoiceStatus.Sent) return invoice.Status == InvoiceStatus.Paid ? "This invoice is already paid." : "Send the invoice first.";
        (invoice.Status, invoice.PaidOn) = (InvoiceStatus.Paid, today);
        return null;
    }
}
