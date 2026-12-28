using System.Security.Claims;
using IntecHub.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace IntecHub.Api.Features;

/// <summary>One CV for each candidate, kept in the database so a backup has everything.</summary>
public static class CandidateFiles
{
    private const int MaxBytes = 4 * 1024 * 1024;
    private const string Pdf = "application/pdf", Word = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

    public static void MapCandidateFiles(this IEndpointRouteBuilder api)
    {
        api.MapPost("/candidates/{id:int}/cv", async (int id, IFormFile file, AppDbContext db, ClaimsPrincipal me, IServiceProvider services) =>
        {
            if (file.Length is 0 or > MaxBytes) return Auth.Problem(400, "The file must be between 1 byte and 4 MB.");
            // The demo lives in the browser of the visitor, so it must stay small.
            if (services.GetService<DemoStore>() is not null && (file.Length > DemoStore.MaxCv || file.Length + await db.CandidateFiles.Where(x => x.CandidateId != id).SumAsync(x => x.Size) > DemoStore.MaxAllCvs))
                return Auth.Problem(400, "In this demo a CV may have 1 MB, and all CVs together 2.5 MB.");
            var name = await db.Candidates.Where(x => x.Id == id && x.ErasedOn == null).Select(x => x.FirstName + " " + x.LastName).SingleOrDefaultAsync();
            if (name is null) return Auth.Problem(404, "This candidate does not exist.");
            using var copy = new MemoryStream();
            await file.CopyToAsync(copy);
            var data = copy.ToArray();
            // The first bytes decide what it is. A name can lie.
            var type = data.AsSpan().StartsWith("%PDF-"u8) ? Pdf : data.AsSpan().StartsWith("PK\x03\x04"u8) && Path.GetExtension(file.FileName).Equals(".docx", StringComparison.OrdinalIgnoreCase) ? Word : null;
            if (type is null) return Auth.Problem(400, "Please choose a PDF or a Word file (.docx).");

            await using var transaction = await db.Database.BeginTransactionAsync();
            await db.CandidateFiles.Where(x => x.CandidateId == id).ExecuteDeleteAsync();
            var fileName = Path.GetFileName(file.FileName);
            db.Add(new CandidateFile { CandidateId = id, FileName = fileName.Length > 200 ? fileName[^200..] : fileName, ContentType = type, Size = data.Length, Data = data, UploadedBy = me.Identity!.Name!, UploadedAtUtc = DateTime.UtcNow });
            db.Log(me, "Candidate", id, $"Uploaded the CV of {name}");
            await db.SaveChangesAsync();
            await transaction.CommitAsync();
            return Results.NoContent();
        }).DisableAntiforgery(); // the API has no cookies, only a token in a header

        api.MapGet("/candidates/{id:int}/cv", async (int id, AppDbContext db, ClaimsPrincipal me) =>
        {
            var file = await db.CandidateFiles.AsNoTracking().SingleOrDefaultAsync(x => x.CandidateId == id);
            if (file is null) return Auth.Problem(404, "There is no CV.");
            db.Log(me, "Candidate", id, $"Downloaded the CV of candidate {id}");
            await db.SaveChangesAsync();
            return Results.File(file.Data, file.ContentType, file.FileName);
        });

        api.MapDelete("/candidates/{id:int}/cv", async (int id, AppDbContext db, ClaimsPrincipal me) =>
        {
            await db.CandidateFiles.Where(x => x.CandidateId == id).ExecuteDeleteAsync();
            db.Log(me, "Candidate", id, $"Deleted the CV of candidate {id}");
            await db.SaveChangesAsync();
            return Results.NoContent();
        });
    }
}
