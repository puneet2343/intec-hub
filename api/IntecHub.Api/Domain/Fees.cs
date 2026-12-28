using IntecHub.Api.Data;

namespace IntecHub.Api.Domain;

/// <summary>How the agency earns money. The rates are assumptions, explained in docs/02-spec.md.</summary>
public static class Fees
{
    public const decimal PermanentRate = 0.20m;
    public const decimal ExecutiveRate = 0.30m;
    public const decimal ContractMargin = 0.15m;
    public const int BillableDaysPerMonth = 20;

    /// <param name="pay">Pounds per year, or per day for a contract.</param>
    public static decimal For(JobType type, decimal pay, int? months) => decimal.Round(type switch
    {
        JobType.Permanent => pay * PermanentRate,
        JobType.Executive => pay * ExecutiveRate,
        // Margin is a share of the price the client pays, not of the contractor's pay.
        JobType.Contract => (pay / (1 - ContractMargin) - pay) * BillableDaysPerMonth * (months ?? throw new ArgumentException("A contract needs a length.")),
        _ => throw new ArgumentOutOfRangeException(nameof(type)),
    }, 2, MidpointRounding.AwayFromZero);

    /// <summary>The chance that a live candidate at this stage is placed. Used only for the forecast.</summary>
    public static decimal Chance(Stage stage) => stage switch
    {
        Stage.Submitted => 0.10m,
        Stage.Interview => 0.30m,
        Stage.Offer => 0.75m,
        _ => 0m,
    };
}
