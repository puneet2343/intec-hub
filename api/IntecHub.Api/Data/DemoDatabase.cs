using System.Data.Common;
using System.Globalization;
using System.Security.Cryptography;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace IntecHub.Api.Data;

/// <summary>
/// Everything that is different when the app runs as an online demo. The demo keeps a small SQLite file for each visitor, the real app uses SQL Server.
/// All queries, rules and endpoints are the same for both.
/// </summary>
public static class DemoDatabase
{
    private const string View = """
        CREATE VIEW vw_Placements AS
        SELECT s.Id AS SubmissionId, s.PlacedOn, s.Fee, s.AgreedPay,
               CAST(julianday(s.PlacedOn) - julianday(v.OpenedOn) AS INTEGER) AS DaysToFill,
               v.Reference, v.Title, v.Type, v.Area,
               c.Name AS ClientName,
               u.Id AS ConsultantId, u.FirstName || ' ' || u.LastName AS ConsultantName,
               p.FirstName || ' ' || p.LastName AS CandidateName
        FROM Submissions AS s
        JOIN Vacancies AS v ON v.Id = s.VacancyId
        JOIN Clients AS c ON c.Id = v.ClientId
        JOIN Users AS u ON u.Id = v.ConsultantId
        JOIN Candidates AS p ON p.Id = s.CandidateId
        WHERE s.Stage = 'Placed';
        """;

    public static string ConnectionString(string file) => new SqliteConnectionStringBuilder { DataSource = file, Pooling = false, ForeignKeys = true }.ToString();

    public static void UseDemoFile(this DbContextOptionsBuilder o, string file) => o.UseSqlite(ConnectionString(file)).AddInterceptors(Functions.One, Values.One);

    public static async Task CreateAsync(AppDbContext db)
    {
        await db.Database.EnsureCreatedAsync();
        await db.Database.ExecuteSqlRawAsync(View);
    }

    /// <summary>SQLite has no decimal type and compares text letter by letter.</summary>
    public static void Conventions(ModelConfigurationBuilder c)
    {
        c.Properties<decimal>().HaveConversion<double>();
        c.Properties<string>().UseCollation("NOCASE");
    }

    /// <summary>SQLite has no sequences and no row versions, so <see cref="Values"/> gives out both.</summary>
    public static void Model(ModelBuilder b)
    {
        b.Entity<Vacancy>().Property(x => x.Version).ValueGeneratedNever().IsConcurrencyToken();
        b.Entity<Submission>().Property(x => x.Version).ValueGeneratedNever().IsConcurrencyToken();
        b.Entity<Invoice>().Property(x => x.Number).ValueGeneratedNever();
    }

    /// <summary>Teaches SQLite the SQL Server functions of the monthly report, and to search without upper and lower case.</summary>
    private sealed class Functions : DbConnectionInterceptor
    {
        public static readonly Functions One = new();
        private static DateOnly Date(string x) => DateOnly.ParseExact(x[..10], "yyyy-MM-dd", CultureInfo.InvariantCulture);

        public override void ConnectionOpened(DbConnection connection, ConnectionEndEventData e)
        {
            var db = (SqliteConnection)connection;
            db.CreateFunction("instr", (string? text, string? part) => text is null || part is null ? (int?)null : text.IndexOf(part, StringComparison.OrdinalIgnoreCase) + 1, true);
            db.CreateFunction("YEAR", (string x) => Date(x).Year, true);
            db.CreateFunction("MONTH", (string x) => Date(x).Month, true);
            db.CreateFunction("DATEFROMPARTS", (int year, int month, int day) => new DateOnly(year, month, day).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), true);
        }

        public override Task ConnectionOpenedAsync(DbConnection connection, ConnectionEndEventData e, CancellationToken cancel = default)
        {
            ConnectionOpened(connection, e);
            return Task.CompletedTask;
        }
    }

    private sealed class Values : SaveChangesInterceptor
    {
        public static readonly Values One = new();

        public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData e, InterceptionResult<int> result, CancellationToken cancel = default)
        {
            var db = (AppDbContext)e.Context!;
            foreach (var x in db.ChangeTracker.Entries().Where(x => x.State is EntityState.Added or EntityState.Modified && x.Entity is Vacancy or Submission))
                x.Property(nameof(Vacancy.Version)).CurrentValue = RandomNumberGenerator.GetBytes(8);

            var invoices = db.ChangeTracker.Entries<Invoice>().Where(x => x.State == EntityState.Added && x.Entity.Number is null).Select(x => x.Entity).ToList();
            if (invoices.Count > 0)
            {
                var last = await db.Invoices.MaxAsync(x => (string?)x.Number, cancel);
                var next = last is null ? 10001 : int.Parse(last[4..], CultureInfo.InvariantCulture) + 1;
                foreach (var x in invoices) x.Number = $"INV-{next++}";
            }
            return result;
        }
    }
}
