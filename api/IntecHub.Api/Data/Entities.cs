using System.ComponentModel.DataAnnotations;

namespace IntecHub.Api.Data;

public enum Role { Director, Operations, Consultant, Resourcer }
public enum JobType { Permanent, Contract, Executive }
public enum Workplace { OnSite, Hybrid, Remote }
public enum VacancyStatus { Open, Filled, Closed }
public enum Stage { Submitted, Interview, Offer, Placed, Rejected }
public enum InterviewKind { Phone, Video, InPerson }
public enum InterviewStatus { Planned, Done, Cancelled }
public enum NoteKind { Note, Call, Email, Meeting }
public enum InvoiceStatus { Draft, Sent, Paid }

public class User
{
    public int Id { get; set; }
    [MaxLength(40)] public required string UserName { get; set; }
    [MaxLength(40)] public required string FirstName { get; set; }
    [MaxLength(40)] public required string LastName { get; set; }
    [MaxLength(80)] public required string JobTitle { get; set; }
    [MaxLength(200)] public string PasswordHash { get; set; } = "";
    public Role Role { get; set; }
    public bool IsActive { get; set; } = true;
    /// <summary>Fees this person should bring in each month. Zero for people who do not place candidates.</summary>
    public decimal MonthlyTarget { get; set; }
    /// <summary>Part of every sign-in token. A new password raises it, which ends all older sessions.</summary>
    public int SessionVersion { get; set; }
}

public class Client
{
    public int Id { get; set; }
    [MaxLength(120)] public required string Name { get; set; }
    [MaxLength(60)] public required string Industry { get; set; }
    public int OwnerId { get; set; }
    public User Owner { get; set; } = null!;
    [MaxLength(60)] public string? Location { get; set; }
    [MaxLength(160)] public string? Website { get; set; }
    /// <summary>Days the client has to pay an invoice.</summary>
    public int PaymentDays { get; set; } = 30;
    public List<Contact> Contacts { get; set; } = [];
}

/// <summary>A person at a client.</summary>
public class Contact
{
    public int Id { get; set; }
    public int ClientId { get; set; }
    public Client Client { get; set; } = null!;
    [MaxLength(80)] public required string Name { get; set; }
    [MaxLength(80)] public required string JobTitle { get; set; }
    [MaxLength(160)] public required string Email { get; set; }
    [MaxLength(30)] public string? Phone { get; set; }
}

/// <summary>One entry of the shared skill list. A fixed list keeps search and matching exact.</summary>
public class Skill
{
    public int Id { get; set; }
    [MaxLength(60)] public required string Name { get; set; }
    [MaxLength(60)] public required string Area { get; set; }
    public List<Candidate> Candidates { get; set; } = [];
    public List<Vacancy> Vacancies { get; set; } = [];
}

public class Candidate
{
    public int Id { get; set; }
    [MaxLength(40)] public required string FirstName { get; set; }
    [MaxLength(40)] public required string LastName { get; set; }
    [MaxLength(160)] public required string Email { get; set; }
    [MaxLength(80)] public required string JobTitle { get; set; }
    [MaxLength(60)] public required string Area { get; set; }
    [MaxLength(60)] public required string Location { get; set; }
    public DateOnly CreatedOn { get; set; }
    public int? ImportBatchId { get; set; }
    [MaxLength(30)] public string? Phone { get; set; }
    /// <summary>First day this person can start. Empty when nobody asked yet.</summary>
    public DateOnly? AvailableFrom { get; set; }
    [MaxLength(1000)] public string? Summary { get; set; }
    /// <summary>Set when the personal data was removed on request. The numbers of old placements stay.</summary>
    public DateOnly? ErasedOn { get; set; }
    public List<Skill> Skills { get; set; } = [];
}

/// <summary>The CV. In its own table, so a list of candidates never loads the files.</summary>
public class CandidateFile
{
    public int Id { get; set; }
    public int CandidateId { get; set; }
    [MaxLength(200)] public required string FileName { get; set; }
    [MaxLength(100)] public required string ContentType { get; set; }
    public int Size { get; set; }
    public required byte[] Data { get; set; }
    [MaxLength(80)] public required string UploadedBy { get; set; }
    public DateTime UploadedAtUtc { get; set; }
}

public class Vacancy
{
    public int Id { get; set; }
    [MaxLength(20)] public required string Reference { get; set; }
    [MaxLength(120)] public required string Title { get; set; }
    public int ClientId { get; set; }
    public Client Client { get; set; } = null!;
    public int ConsultantId { get; set; }
    public User Consultant { get; set; } = null!;
    public JobType Type { get; set; }
    [MaxLength(60)] public required string Area { get; set; }
    [MaxLength(60)] public required string Location { get; set; }
    public Workplace Workplace { get; set; }
    /// <summary>Pounds per year, or per day for a contract.</summary>
    public decimal PayFrom { get; set; }
    public decimal PayTo { get; set; }
    /// <summary>Only for a contract.</summary>
    public int? Months { get; set; }
    /// <summary>Only for a contract: true when the role is outside the IR35 tax rules.</summary>
    public bool? OutsideIr35 { get; set; }
    public DateOnly OpenedOn { get; set; }
    public DateOnly? ClosedOn { get; set; }
    public VacancyStatus Status { get; set; }
    [MaxLength(4000)] public string? Description { get; set; }
    [MaxLength(200)] public string? ClosedReason { get; set; }
    public List<Submission> Submissions { get; set; } = [];
    public List<Skill> Skills { get; set; } = [];
    [Timestamp] public byte[] Version { get; set; } = [];
}

/// <summary>One candidate put forward for one vacancy.</summary>
public class Submission
{
    public int Id { get; set; }
    public int VacancyId { get; set; }
    public Vacancy Vacancy { get; set; } = null!;
    public int CandidateId { get; set; }
    public Candidate Candidate { get; set; } = null!;
    public Stage Stage { get; set; }
    public DateOnly SubmittedOn { get; set; }
    public DateOnly? InterviewOn { get; set; }
    public DateOnly? OfferOn { get; set; }
    public DateOnly? PlacedOn { get; set; }
    public DateOnly? RejectedOn { get; set; }
    /// <summary>Date of the latest change, whichever stage that was.</summary>
    public DateOnly ChangedOn { get; set; }
    public decimal? AgreedPay { get; set; }
    /// <summary>Fixed on the day of the placement, so a later change of the fee rules does not rewrite history.</summary>
    public decimal? Fee { get; set; }
    /// <summary>First and last working day of a placed candidate. Only a contract has a last day.</summary>
    public DateOnly? StartsOn { get; set; }
    public DateOnly? EndsOn { get; set; }
    public List<Interview> Interviews { get; set; } = [];
    public List<Invoice> Invoices { get; set; } = [];
    /// <summary>SQL Server changes this on every update. It stops two people from overwriting each other.</summary>
    [Timestamp] public byte[] Version { get; set; } = [];
}

public class Interview
{
    public int Id { get; set; }
    public int SubmissionId { get; set; }
    public Submission Submission { get; set; } = null!;
    public DateTime StartsAtUtc { get; set; }
    public int Minutes { get; set; }
    public InterviewKind Kind { get; set; }
    /// <summary>A meeting link, a phone number or an address.</summary>
    [MaxLength(200)] public string? Place { get; set; }
    public InterviewStatus Status { get; set; }
    /// <summary>1 to 5, only after the interview.</summary>
    public int? Rating { get; set; }
    [MaxLength(1000)] public string? Feedback { get; set; }
}

public class WorkTask
{
    public int Id { get; set; }
    [MaxLength(160)] public required string Title { get; set; }
    public DateOnly DueOn { get; set; }
    public int AssigneeId { get; set; }
    public User Assignee { get; set; } = null!;
    public int CreatedById { get; set; }
    public User CreatedBy { get; set; } = null!;
    public DateOnly? DoneOn { get; set; }
    public int? CandidateId { get; set; }
    public Candidate? Candidate { get; set; }
    public int? VacancyId { get; set; }
    public Vacancy? Vacancy { get; set; }
    public int? ClientId { get; set; }
    public Client? Client { get; set; }
}

/// <summary>A note, call, email or meeting about one candidate, one vacancy or one client.</summary>
public class Note
{
    public int Id { get; set; }
    public NoteKind Kind { get; set; }
    [MaxLength(2000)] public required string Text { get; set; }
    public int AuthorId { get; set; }
    public User Author { get; set; } = null!;
    public DateTime AtUtc { get; set; }
    public int? CandidateId { get; set; }
    public int? VacancyId { get; set; }
    public int? ClientId { get; set; }
}

public class Invoice
{
    public int Id { get; set; }
    /// <summary>Given out by the database, see AppDbContext.</summary>
    [MaxLength(20)] public string Number { get; set; } = null!;
    public int SubmissionId { get; set; }
    public Submission Submission { get; set; } = null!;
    /// <summary>Before VAT. All invoices of one placement add up to its fee.</summary>
    public decimal Amount { get; set; }
    [MaxLength(80)] public required string Text { get; set; }
    /// <summary>The planned day while it is a draft, the real day after it was sent.</summary>
    public DateOnly IssuedOn { get; set; }
    public DateOnly DueOn { get; set; }
    public DateOnly? PaidOn { get; set; }
    public InvoiceStatus Status { get; set; }
}

/// <summary>A private address where a client can follow the open vacancies without an account.</summary>
public class ShareLink
{
    public int Id { get; set; }
    public int ClientId { get; set; }
    public Client Client { get; set; } = null!;
    /// <summary>Only the hash is kept, so nobody can read a working link out of the database.</summary>
    [MaxLength(64)] public required string TokenHash { get; set; }
    [MaxLength(80)] public required string CreatedBy { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime ExpiresAtUtc { get; set; }
    public DateTime? LastOpenedAtUtc { get; set; }
}

/// <summary>Who did what, and when. Rows are only ever added.</summary>
public class AuditEntry
{
    public int Id { get; set; }
    public DateTime AtUtc { get; set; }
    [MaxLength(80)] public required string UserName { get; set; }
    [MaxLength(20)] public required string Area { get; set; }
    public int? EntityId { get; set; }
    [MaxLength(300)] public required string Text { get; set; }
}

public class ImportBatch
{
    public int Id { get; set; }
    [MaxLength(200)] public required string FileName { get; set; }
    [MaxLength(80)] public required string UploadedBy { get; set; }
    public DateTime UploadedAtUtc { get; set; }
    public int RowsSaved { get; set; }
    public int RowsRejected { get; set; }
}

/// <summary>One row of the SQL view dbo.vw_Placements. Every report about fees reads from it.</summary>
public class PlacementRow
{
    public int SubmissionId { get; set; }
    public DateOnly PlacedOn { get; set; }
    public decimal Fee { get; set; }
    public decimal AgreedPay { get; set; }
    public int DaysToFill { get; set; }
    public required string Reference { get; set; }
    public required string Title { get; set; }
    public JobType Type { get; set; }
    public required string Area { get; set; }
    public required string ClientName { get; set; }
    public int ConsultantId { get; set; }
    public required string ConsultantName { get; set; }
    public required string CandidateName { get; set; }
}
