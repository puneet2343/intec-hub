using IntecHub.Api.Data;

namespace IntecHub.Api.Domain;

public static class Pipeline
{
    public static readonly Stage[] Live = [Stage.Submitted, Stage.Interview, Stage.Offer];

    public static bool CanMove(Stage from, Stage to) => (from, to) switch
    {
        (Stage.Submitted, Stage.Interview) or (Stage.Interview, Stage.Offer) or (Stage.Offer, Stage.Placed) => true,
        (_, Stage.Rejected) => Live.Contains(from),
        _ => false,
    };

    /// <summary>
    /// Moves one candidate. A placement also fills the vacancy and rejects everybody else who was still in it.
    /// All submissions of the vacancy must be loaded. Returns an error text, or null when the move is done.
    /// </summary>
    public static string? Move(Vacancy vacancy, Submission submission, Stage to, decimal? agreedPay, DateOnly today, DateOnly? startsOn = null)
    {
        if (vacancy.Status != VacancyStatus.Open) return "This vacancy is no longer open.";
        if (!CanMove(submission.Stage, to)) return $"A candidate cannot go from {submission.Stage} to {to}.";
        if (to == Stage.Placed && agreedPay is not > 0) return "Enter the agreed pay.";
        if (to == Stage.Placed && agreedPay > 2_000_000) return "The agreed pay is too high.";
        if (to == Stage.Placed && (startsOn < today || startsOn > today.AddYears(1))) return "The start date must be today or within one year.";

        submission.Stage = to;
        submission.ChangedOn = today;
        switch (to)
        {
            case Stage.Interview: submission.InterviewOn = today; break;
            case Stage.Offer: submission.OfferOn = today; break;
            case Stage.Rejected: submission.RejectedOn = today; break;
            case Stage.Placed:
                submission.PlacedOn = today;
                submission.AgreedPay = agreedPay;
                submission.StartsOn = startsOn ?? today;
                submission.EndsOn = vacancy.Months is { } months ? submission.StartsOn.Value.AddMonths(months).AddDays(-1) : null;
                submission.Fee = Fees.For(vacancy.Type, agreedPay!.Value, vacancy.Months);
                vacancy.Status = VacancyStatus.Filled;
                vacancy.ClosedOn = today;
                RejectLive(vacancy, today);
                break;
        }
        return null;
    }

    /// <summary>Ends an open vacancy without a placement.</summary>
    public static string? Close(Vacancy vacancy, string reason, DateOnly today)
    {
        if (vacancy.Status != VacancyStatus.Open) return "This vacancy is no longer open.";
        vacancy.Status = VacancyStatus.Closed;
        vacancy.ClosedOn = today;
        vacancy.ClosedReason = reason;
        RejectLive(vacancy, today);
        return null;
    }

    private static void RejectLive(Vacancy vacancy, DateOnly today)
    {
        foreach (var other in vacancy.Submissions.Where(x => Live.Contains(x.Stage)))
        {
            other.Stage = Stage.Rejected;
            other.RejectedOn = other.ChangedOn = today;
        }
    }
}
