using IntecHub.Api.Data;
using IntecHub.Api.Domain;

namespace IntecHub.Tests;

public class RulesTests
{
    private static readonly DateOnly Today = new(2026, 12, 28);

    [Fact] public void Permanent_fee_is_20_percent() => Assert.Equal(12_000m, Fees.For(JobType.Permanent, 60_000, null));
    [Fact] public void Executive_fee_is_30_percent() => Assert.Equal(45_000m, Fees.For(JobType.Executive, 150_000, null));

    [Fact]
    public void Contract_margin_is_a_share_of_the_charge_rate()
    {
        // Pay 340 a day means a charge of 400, so 60 a day for 20 days in each of 3 months.
        Assert.Equal(3_600m, Fees.For(JobType.Contract, 340, 3));
        Assert.Throws<ArgumentException>(() => Fees.For(JobType.Contract, 340, null));
    }

    [Theory]
    [InlineData(Stage.Submitted, Stage.Interview, true)]
    [InlineData(Stage.Submitted, Stage.Offer, false)]
    [InlineData(Stage.Submitted, Stage.Placed, false)]
    [InlineData(Stage.Offer, Stage.Placed, true)]
    [InlineData(Stage.Offer, Stage.Interview, false)]
    [InlineData(Stage.Interview, Stage.Rejected, true)]
    [InlineData(Stage.Placed, Stage.Rejected, false)]
    [InlineData(Stage.Rejected, Stage.Submitted, false)]
    public void Stages_cannot_be_skipped(Stage from, Stage to, bool allowed) => Assert.Equal(allowed, Pipeline.CanMove(from, to));

    private static Vacancy WithTwoCandidates() => new()
    {
        Reference = "INT-1", Title = "Test", Area = Areas.All[0], Location = "London", Type = JobType.Permanent, PayFrom = 50_000, PayTo = 60_000, OpenedOn = Today.AddDays(-30),
        Submissions = [new() { Stage = Stage.Offer }, new() { Stage = Stage.Interview }],
    };

    [Fact]
    public void Placing_fills_the_vacancy_and_rejects_the_others()
    {
        var v = WithTwoCandidates();
        Assert.Null(Pipeline.Move(v, v.Submissions[0], Stage.Placed, 55_000, Today));
        Assert.Equal((VacancyStatus.Filled, Today), (v.Status, v.ClosedOn!.Value));
        Assert.Equal((Stage.Placed, 11_000m), (v.Submissions[0].Stage, v.Submissions[0].Fee!.Value));
        Assert.Equal((Stage.Rejected, Today), (v.Submissions[1].Stage, v.Submissions[1].RejectedOn!.Value));
        Assert.NotNull(Pipeline.Move(v, v.Submissions[0], Stage.Rejected, null, Today)); // a filled vacancy is finished
    }

    [Fact]
    public void Closing_rejects_everybody_and_works_once()
    {
        var v = WithTwoCandidates();
        Assert.Null(Pipeline.Close(v, "Budget stopped", Today));
        Assert.Equal((VacancyStatus.Closed, Today, "Budget stopped"), (v.Status, v.ClosedOn!.Value, v.ClosedReason));
        Assert.All(v.Submissions, x => Assert.Equal((Stage.Rejected, Today), (x.Stage, x.RejectedOn!.Value)));
        Assert.NotNull(Pipeline.Close(v, "Again", Today));
    }

    [Theory] [InlineData(3)] [InlineData(7)] [InlineData(12)]
    public void Contract_invoices_add_up_to_the_fee(int months)
    {
        var v = WithTwoCandidates();
        (v.Type, v.Months) = (JobType.Contract, months);
        var s = v.Submissions[0];
        Assert.Null(Pipeline.Move(v, s, Stage.Placed, 333, Today, new(2027, 1, 31)));
        var invoices = Billing.Plan(v, s, 14);
        Assert.Equal(months, invoices.Count);
        Assert.Equal(s.Fee, invoices.Sum(x => x.Amount));
        Assert.All(invoices, x => Assert.Equal((InvoiceStatus.Draft, x.IssuedOn.AddDays(14)), (x.Status, x.DueOn)));
        Assert.Equal(s.EndsOn, invoices[^1].IssuedOn);
        Assert.Equal(new DateOnly(2027, 2, 27), invoices[0].IssuedOn); // January 31 plus a month is February 28, minus one day
    }

    [Fact]
    public void An_invoice_is_sent_and_then_paid_in_that_order()
    {
        var v = WithTwoCandidates();
        Pipeline.Move(v, v.Submissions[0], Stage.Placed, 55_000, Today, Today.AddDays(20));
        var invoice = Assert.Single(Billing.Plan(v, v.Submissions[0], 30));
        Assert.Equal((11_000m, Today.AddDays(20)), (invoice.Amount, invoice.IssuedOn));
        Assert.NotNull(Billing.Pay(invoice, Today));
        Assert.Null(Billing.Send(invoice, 30, Today));
        Assert.Equal((Today, Today.AddDays(30)), (invoice.IssuedOn, invoice.DueOn));
        Assert.NotNull(Billing.Send(invoice, 30, Today));
        Assert.Null(Billing.Pay(invoice, Today));
        Assert.Equal(Today, invoice.PaidOn);
    }

    [Fact]
    public void UK_time_changes_with_summer_time()
    {
        Assert.Equal(new DateTime(2027, 1, 15, 9, 0, 0), Clock.ToUtc(new(2027, 1, 15), new(9, 0)));
        Assert.Equal(new DateTime(2027, 7, 15, 8, 0, 0), Clock.ToUtc(new(2027, 7, 15), new(9, 0)));
        Assert.Equal(new DateTime(2027, 3, 28, 1, 30, 0), Clock.ToUtc(new(2027, 3, 28), new(1, 30))); // this half hour does not exist
    }

    [Theory] [InlineData(null)] [InlineData(0)] [InlineData(-5)]
    public void Placing_needs_the_agreed_pay(int? pay)
    {
        var v = WithTwoCandidates();
        Assert.NotNull(Pipeline.Move(v, v.Submissions[0], Stage.Placed, pay, Today));
        Assert.Equal((Stage.Offer, VacancyStatus.Open), (v.Submissions[0].Stage, v.Status));
    }

    [Fact]
    public void Period_counts_part_months_and_the_period_before()
    {
        Assert.Equal(12m, new Period(new(2026, 1, 1), new(2026, 12, 31)).Months);
        Assert.Equal(1.5m, new Period(new(2026, 4, 16), new(2026, 5, 31)).Months);
        Assert.Equal(new Period(new(2026, 1, 22), new(2026, 1, 31)), new Period(new(2026, 2, 1), new(2026, 2, 10)).Previous());
        Assert.Equal(new DateOnly(2026, 1, 1), Period.Quick(null, new(2024, 1, 1), Today).From);
        Assert.Equal(new DateOnly(2026, 12, 20), Period.Quick("all", new(2026, 12, 20), Today).From);
    }

    [Theory] [InlineData("30d", 30)] [InlineData("13w", 13)] [InlineData("12m", 12)]
    public void Chart_buckets_keep_every_pound(string range, int bars)
    {
        var p = Period.Quick(range, new(2024, 1, 1), Today);
        var days = Enumerable.Range(0, p.Days).Select(i => new DayAmount(p.From.AddDays(i), i + 1)).ToList();
        var points = Buckets.Build(days, p);
        Assert.Equal(bars, points.Count);
        Assert.Equal(days.Sum(x => x.Amount), points.Sum(x => x.Value));
    }
}

public class CandidateImportTests
{
    private static RawCandidate Row(int n, string email, string first = "Ann", string last = "Lee", string title = "Tester", string area = "Data & BI") => new(n, first, last, email, title, area, "London");
    private static ImportResult Check(params RawCandidate[] rows) =>
        CandidateImport.Check(rows, new HashSet<string> { "old@example.com" }, [new("Old", "Person", "Tester")]);

    [Fact]
    public void Good_row_is_cleaned()
    {
        var row = Assert.Single(Check(Row(2, " Ann.Lee@Example.com ", "  Ann ", area: "data & bi")).Valid);
        Assert.Equal(("Ann", "ann.lee@example.com", "Data & BI"), (row.FirstName, row.Email, row.Area));
    }

    [Theory]
    [InlineData("OLD@example.com", "already in the system")]
    [InlineData("", "Email is missing")]
    [InlineData("not-an-email", "does not look right")]
    [InlineData("a@b@example.com", "does not look right")]
    public void Bad_email_is_rejected(string email, string reason) => Assert.Contains(reason, Assert.Single(Check(Row(2, email)).Rejected).Reason);

    [Fact]
    public void Same_email_twice_names_the_first_row()
    {
        var r = Check(Row(2, "a@example.com"), Row(3, "A@EXAMPLE.COM"));
        Assert.Single(r.Valid);
        Assert.Contains("same email as row 2", Assert.Single(r.Rejected).Reason);
    }

    [Fact]
    public void Same_person_with_another_email_is_a_warning()
    {
        var r = Check(Row(2, "new@example.com", "Old", "Person"), Row(3, "x@example.com"), Row(4, "y@example.com"));
        Assert.Equal(3, r.Valid.Count);
        Assert.Equal([2, 4], r.Warnings.Select(x => x.Row));
    }

    [Fact]
    public void Every_problem_is_listed_and_formulas_are_refused()
    {
        var reason = Assert.Single(Check(Row(2, "a@example.com", "=1+1", "", area: "Cooking")).Rejected).Reason;
        Assert.Contains("First name cannot start with =", reason);
        Assert.Contains("Last name is missing", reason);
        Assert.Contains("Cooking", reason);
    }

    [Theory] [InlineData("x.txt", "a", "choose a .csv or .xlsx")] [InlineData("x.xlsx", "not excel", "could not be read")]
    [InlineData("x.csv", "a,b\n1,2", "Missing column: FirstName")] [InlineData("x.csv", "First Name,last_name,EMAIL,JobTitle,Area,Location\n", "no rows")]
    public void Bad_file_has_a_clear_message(string name, string text, string message)
    {
        var ex = Assert.Throws<ImportFileException>(() => CandidateImport.Read(new MemoryStream(System.Text.Encoding.UTF8.GetBytes(text)), name));
        Assert.Contains(message, ex.Message);
    }
}
