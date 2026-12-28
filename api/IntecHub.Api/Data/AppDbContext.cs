using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace IntecHub.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Client> Clients => Set<Client>();
    public DbSet<Candidate> Candidates => Set<Candidate>();
    public DbSet<Vacancy> Vacancies => Set<Vacancy>();
    public DbSet<Submission> Submissions => Set<Submission>();
    public DbSet<ImportBatch> ImportBatches => Set<ImportBatch>();
    public DbSet<Contact> Contacts => Set<Contact>();
    public DbSet<Skill> Skills => Set<Skill>();
    public DbSet<CandidateFile> CandidateFiles => Set<CandidateFile>();
    public DbSet<Interview> Interviews => Set<Interview>();
    public DbSet<WorkTask> Tasks => Set<WorkTask>();
    public DbSet<Note> Notes => Set<Note>();
    public DbSet<Invoice> Invoices => Set<Invoice>();
    public DbSet<ShareLink> ShareLinks => Set<ShareLink>();
    public DbSet<AuditEntry> AuditEntries => Set<AuditEntry>();
    public DbSet<PlacementRow> Placements => Set<PlacementRow>();

    protected override void ConfigureConventions(ModelConfigurationBuilder c)
    {
        c.Properties<decimal>().HavePrecision(12, 2);
        // Words instead of numbers in the database, so a report writer can read the tables.
        c.Properties<Role>().HaveConversion<string>().HaveMaxLength(20);
        c.Properties<JobType>().HaveConversion<string>().HaveMaxLength(20);
        c.Properties<Workplace>().HaveConversion<string>().HaveMaxLength(20);
        c.Properties<VacancyStatus>().HaveConversion<string>().HaveMaxLength(20);
        c.Properties<Stage>().HaveConversion<string>().HaveMaxLength(20);
        c.Properties<InterviewKind>().HaveConversion<string>().HaveMaxLength(20);
        c.Properties<InterviewStatus>().HaveConversion<string>().HaveMaxLength(20);
        c.Properties<NoteKind>().HaveConversion<string>().HaveMaxLength(20);
        c.Properties<InvoiceStatus>().HaveConversion<string>().HaveMaxLength(20);
        c.Properties<DateTime>().HaveConversion<UtcConverter>();
        if (Database.IsSqlite()) DemoDatabase.Conventions(c);
    }

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<User>().HasIndex(x => x.UserName).IsUnique();
        b.Entity<Client>(e =>
        {
            e.HasIndex(x => x.Name).IsUnique();
            e.HasOne(x => x.Owner).WithMany().OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<Candidate>(e =>
        {
            e.HasIndex(x => x.Email).IsUnique();
            e.HasIndex(x => new { x.LastName, x.FirstName });
            e.HasOne<ImportBatch>().WithMany().HasForeignKey(x => x.ImportBatchId).OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<Vacancy>(e =>
        {
            e.HasIndex(x => x.Reference).IsUnique();
            e.HasIndex(x => new { x.Status, x.OpenedOn });
            e.HasOne(x => x.Client).WithMany().OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Consultant).WithMany().OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_Vacancies_Pay", "[PayFrom] > 0 AND [PayTo] >= [PayFrom]");
                t.HasCheckConstraint("CK_Vacancies_Contract", "([Type] = 'Contract' AND [Months] > 0) OR ([Type] <> 'Contract' AND [Months] IS NULL)");
            });
        });
        b.Entity<Submission>(e =>
        {
            // The database itself refuses the same candidate twice on one vacancy, and two placements on one vacancy.
            e.HasIndex(x => new { x.VacancyId, x.CandidateId }).IsUnique();
            e.HasIndex(x => x.VacancyId).IsUnique().HasFilter("[Stage] = 'Placed'").HasDatabaseName("UX_Submissions_OnePlacement");
            e.HasIndex(x => x.PlacedOn);
            e.HasIndex(x => x.SubmittedOn);
            e.HasIndex(x => x.InterviewOn);
            e.HasIndex(x => x.ChangedOn);
            e.HasOne(x => x.Candidate).WithMany().OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t => t.HasCheckConstraint("CK_Submissions_Placed",
                "[Stage] <> 'Placed' OR ([PlacedOn] IS NOT NULL AND [Fee] > 0 AND [AgreedPay] > 0)"));
        });
        b.Entity<Contact>().HasOne(x => x.Client).WithMany(x => x.Contacts).OnDelete(DeleteBehavior.Cascade);
        b.Entity<Skill>(e =>
        {
            e.HasIndex(x => x.Name).IsUnique();
            e.HasMany(x => x.Candidates).WithMany(x => x.Skills).UsingEntity("CandidateSkills");
            e.HasMany(x => x.Vacancies).WithMany(x => x.Skills).UsingEntity("VacancySkills");
        });
        b.Entity<CandidateFile>(e =>
        {
            e.HasIndex(x => x.CandidateId).IsUnique();
            e.HasOne<Candidate>().WithMany().HasForeignKey(x => x.CandidateId).OnDelete(DeleteBehavior.Cascade);
        });
        b.Entity<Interview>(e =>
        {
            e.HasIndex(x => x.StartsAtUtc);
            e.ToTable(t => t.HasCheckConstraint("CK_Interviews_Rating", "[Rating] IS NULL OR ([Rating] BETWEEN 1 AND 5 AND [Status] = 'Done')"));
        });
        b.Entity<WorkTask>(e =>
        {
            e.HasIndex(x => new { x.AssigneeId, x.DoneOn, x.DueOn });
            e.HasOne(x => x.Assignee).WithMany().OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.CreatedBy).WithMany().OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Candidate).WithMany().OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Vacancy).WithMany().OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Client).WithMany().OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<Note>(e =>
        {
            e.HasOne(x => x.Author).WithMany().OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Candidate>().WithMany().HasForeignKey(x => x.CandidateId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Vacancy>().WithMany().HasForeignKey(x => x.VacancyId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Client>().WithMany().HasForeignKey(x => x.ClientId).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t => t.HasCheckConstraint("CK_Notes_OneSubject",
                "(CASE WHEN [CandidateId] IS NULL THEN 0 ELSE 1 END + CASE WHEN [VacancyId] IS NULL THEN 0 ELSE 1 END + CASE WHEN [ClientId] IS NULL THEN 0 ELSE 1 END) = 1"));
        });
        if (Database.IsSqlite()) DemoDatabase.Model(b);
        else
        {
            b.HasSequence<int>("InvoiceNumbers").StartsAt(10001);
            b.Entity<Invoice>().Property(x => x.Number).HasDefaultValueSql("'INV-' + CAST(NEXT VALUE FOR dbo.InvoiceNumbers AS varchar(12))");
        }
        b.Entity<Invoice>(e =>
        {
            e.HasIndex(x => x.Number).IsUnique();
            e.HasIndex(x => new { x.Status, x.DueOn });
            e.HasOne(x => x.Submission).WithMany(x => x.Invoices).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t => t.HasCheckConstraint("CK_Invoices_Paid", "[Amount] > 0 AND (([Status] = 'Paid' AND [PaidOn] IS NOT NULL) OR ([Status] <> 'Paid' AND [PaidOn] IS NULL))"));
        });
        b.Entity<ShareLink>().HasIndex(x => x.TokenHash).IsUnique();
        b.Entity<AuditEntry>().HasIndex(x => x.AtUtc);
        b.Entity<PlacementRow>().HasNoKey().ToView("vw_Placements");
    }
}

/// <summary>SQL Server forgets that a time is UTC. This says so again, and the browser gets a "Z".</summary>
public class UtcConverter() : ValueConverter<DateTime, DateTime>(x => x, x => DateTime.SpecifyKind(x, DateTimeKind.Utc));
