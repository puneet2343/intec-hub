using System.Security.Claims;
using IntecHub.Api.Data;
using IntecHub.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace IntecHub.Api.Features;

public record ImportPreview(string FileName, int Valid, int RejectedCount, int WarningCount, List<RowMessage> Rejected, List<RowMessage> Warnings);
public record ImportRow(int Id, string FileName, string UploadedBy, DateTime UploadedAtUtc, int RowsSaved, int RowsRejected);

public static class Imports
{
    private const int MaxShown = 200;

    public static void MapImports(this IEndpointRouteBuilder api)
    {
        var group = api.MapGroup("/imports").RequireAuthorization(p => p.RequireRole(nameof(Role.Director), nameof(Role.Operations), nameof(Role.Resourcer)));

        group.MapGet("", async (AppDbContext db) => await db.ImportBatches.OrderByDescending(x => x.Id).Take(10)
            .Select(x => new ImportRow(x.Id, x.FileName, x.UploadedBy, DateTime.SpecifyKind(x.UploadedAtUtc, DateTimeKind.Utc), x.RowsSaved, x.RowsRejected)).ToListAsync());

        // The API has no cookies, only a token in a header, so another site cannot send these forms for the user.
        group.MapPost("/candidates/check", async (IFormFile file, AppDbContext db) => await RunAsync(async () =>
            Results.Ok(Preview(Name(file), await CheckAsync(file, db))))).DisableAntiforgery();

        group.MapPost("/candidates", async (IFormFile file, AppDbContext db, ClaimsPrincipal me, TimeProvider clock) => await RunAsync(async () =>
        {
            var result = await CheckAsync(file, db); // checked again: the browser is not trusted to say what was valid
            if (result.Valid.Count == 0) throw new ImportFileException("No row can be saved.");
            var batch = new ImportBatch
            {
                FileName = Name(file), UploadedBy = me.Identity!.Name!, UploadedAtUtc = clock.GetUtcNow().UtcDateTime,
                RowsSaved = result.Valid.Count, RowsRejected = result.Rejected.Count,
            };
            await using var transaction = await db.Database.BeginTransactionAsync();
            db.Add(batch);
            await db.SaveChangesAsync();
            db.AddRange(result.Valid.Select(x => new Candidate
            {
                FirstName = x.FirstName, LastName = x.LastName, Email = x.Email, JobTitle = x.JobTitle, Area = x.Area, Location = x.Location,
                CreatedOn = clock.Today(), ImportBatchId = batch.Id,
            }));
            db.Log(me, "Candidate", null, $"Imported {result.Valid.Count} candidates from {batch.FileName}");
            try { await db.SaveChangesAsync(); }
            catch (DbUpdateException) { throw new ImportFileException("Nothing was saved: somebody added one of these candidates just now. Please check the file again."); }
            await transaction.CommitAsync();
            return Results.Ok(Preview(batch.FileName, result));
        })).DisableAntiforgery();
    }

    private static async Task<ImportResult> CheckAsync(IFormFile file, AppDbContext db)
    {
        if (file.Length > CandidateImport.MaxBytes) throw new ImportFileException("The file is larger than 4 MB. Please split it.");
        using var copy = new MemoryStream();
        await file.CopyToAsync(copy);
        copy.Position = 0;
        var rows = CandidateImport.Read(copy, file.FileName);

        var emails = rows.Select(x => x.Email.Trim().ToLowerInvariant()).Distinct().ToList();
        var lastNames = rows.Select(x => x.LastName.Trim()).Distinct().ToList();
        var existing = await db.Candidates.Where(x => emails.Contains(x.Email)).Select(x => x.Email).ToListAsync();
        var people = await db.Candidates.Where(x => lastNames.Contains(x.LastName)).Select(x => new ExistingPerson(x.FirstName, x.LastName, x.JobTitle)).ToListAsync();
        return CandidateImport.Check(rows, existing.Select(x => x.ToLowerInvariant()).ToHashSet(), people);
    }

    private static ImportPreview Preview(string name, ImportResult r) =>
        new(name, r.Valid.Count, r.Rejected.Count, r.Warnings.Count, [.. r.Rejected.Take(MaxShown)], [.. r.Warnings.Take(MaxShown)]);

    private static string Name(IFormFile file) => Path.GetFileName(file.FileName) is { Length: > 200 } long_ ? long_[^200..] : Path.GetFileName(file.FileName);

    private static async Task<IResult> RunAsync(Func<Task<IResult>> work)
    {
        try { return await work(); }
        catch (ImportFileException ex) { return Auth.Problem(400, ex.Message); }
    }
}
