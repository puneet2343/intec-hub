using System.Security.Claims;
using IntecHub.Api.Data;
using IntecHub.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace IntecHub.Api.Features;

public record ClientRow(int Id, string Name, string Industry, string Owner, int Open, int Placements, decimal Fees);
public record ContactRow(int Id, string Name, string JobTitle, string Email, string? Phone);
public record ClientVacancy(int Id, string Reference, string Title, JobType Type, VacancyStatus Status, DateOnly OpenedOn, int Candidates);
public record ShareRow(int Id, string CreatedBy, DateTime CreatedAtUtc, DateTime ExpiresAtUtc, DateTime? LastOpenedAtUtc);
public record ClientDetail(int Id, string Name, string Industry, string? Location, string? Website, int PaymentDays, int OwnerId, string Owner, bool CanEdit,
    int Open, int Total, int Placements, decimal Fees, decimal Unpaid, List<ContactRow> Contacts, List<ClientVacancy> Vacancies, List<ShareRow> Links);
public record ClientInput(string? Name, string? Industry, string? Location, string? Website, int PaymentDays, int? OwnerId);
public record ContactInput(string? Name, string? JobTitle, string? Email, string? Phone);

public static class Clients
{
    public static void MapClients(this IEndpointRouteBuilder api)
    {
        api.MapGet("/clients", async (AppDbContext db) => await db.Clients.OrderBy(x => x.Name)
            .Select(x => new ClientRow(x.Id, x.Name, x.Industry, x.Owner.FirstName + " " + x.Owner.LastName,
                db.Vacancies.Count(v => v.ClientId == x.Id && v.Status == VacancyStatus.Open),
                db.Submissions.Count(s => s.Vacancy.ClientId == x.Id && s.Stage == Stage.Placed),
                db.Submissions.Where(s => s.Vacancy.ClientId == x.Id && s.Stage == Stage.Placed).Sum(s => s.Fee) ?? 0)).ToListAsync());

        api.MapGet("/clients/{id:int}", async (int id, AppDbContext db, ClaimsPrincipal me, TimeProvider clock) =>
        {
            var c = await db.Clients.AsNoTracking().Include(x => x.Owner).Include(x => x.Contacts).SingleOrDefaultAsync(x => x.Id == id);
            if (c is null) return Auth.Problem(404, "This client does not exist.");
            var work = db.Vacancies.Where(x => x.ClientId == id);
            var placed = db.Submissions.Where(x => x.Vacancy.ClientId == id && x.Stage == Stage.Placed);
            var now = clock.GetUtcNow().UtcDateTime;
            var may = MayEdit(me, c);
            return Results.Ok(new ClientDetail(c.Id, c.Name, c.Industry, c.Location, c.Website, c.PaymentDays, c.OwnerId, $"{c.Owner.FirstName} {c.Owner.LastName}", may,
                await work.CountAsync(x => x.Status == VacancyStatus.Open), await work.CountAsync(), await placed.CountAsync(), await placed.SumAsync(x => x.Fee) ?? 0,
                await db.Invoices.Where(x => x.Submission.Vacancy.ClientId == id && x.Status == InvoiceStatus.Sent).SumAsync(x => x.Amount),
                [.. c.Contacts.OrderBy(x => x.Id).Select(x => new ContactRow(x.Id, x.Name, x.JobTitle, x.Email, x.Phone))],
                await work.OrderByDescending(x => x.Status == VacancyStatus.Open).ThenByDescending(x => x.OpenedOn).ThenByDescending(x => x.Id).Take(8)
                    .Select(x => new ClientVacancy(x.Id, x.Reference, x.Title, x.Type, x.Status, x.OpenedOn, x.Submissions.Count)).ToListAsync(),
                !may ? [] : await db.ShareLinks.Where(x => x.ClientId == id && x.ExpiresAtUtc > now).OrderByDescending(x => x.Id)
                    .Select(x => new ShareRow(x.Id, x.CreatedBy, x.CreatedAtUtc, x.ExpiresAtUtc, x.LastOpenedAtUtc)).ToListAsync()));
        });

        api.MapPost("/clients", async (ClientInput r, AppDbContext db, ClaimsPrincipal me) =>
        {
            if (me.IsInRole(nameof(Role.Resourcer))) return Auth.Problem(403, "Your account may not add clients.");
            var owner = me.IsManager() ? r.OwnerId ?? 0 : me.UserId();
            if (await CheckAsync(r, 0, owner, db) is { } error) return error;
            var c = new Client { Name = r.Name!.Trim(), Industry = r.Industry!.Trim(), Location = r.Location.OrNull(), Website = r.Website.OrNull(), PaymentDays = r.PaymentDays, OwnerId = owner };
            await db.AddAndLogAsync(me, c, "Client", x => x.Id, $"Added {c.Name}");
            return Results.Created($"/api/clients/{c.Id}", new { c.Id });
        });

        api.MapPut("/clients/{id:int}", async (int id, ClientInput r, AppDbContext db, ClaimsPrincipal me) =>
        {
            var (c, no) = await FindAsync(id, db, me);
            if (c is null) return no!;
            var owner = me.IsManager() ? r.OwnerId ?? c.OwnerId : c.OwnerId;
            if (await CheckAsync(r, id, owner, db) is { } error) return error;
            (c.Name, c.Industry, c.Location, c.Website, c.PaymentDays, c.OwnerId) = (r.Name!.Trim(), r.Industry!.Trim(), r.Location.OrNull(), r.Website.OrNull(), r.PaymentDays, owner);
            db.Log(me, "Client", id, $"Changed {c.Name}");
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        api.MapPost("/clients/{id:int}/contacts", async (int id, ContactInput r, AppDbContext db, ClaimsPrincipal me) =>
        {
            var (c, no) = await FindAsync(id, db, me);
            if (c is null) return no!;
            if (Check(r) is { } error) return Auth.Problem(400, error);
            db.Add(new Contact { ClientId = id, Name = r.Name!.Trim(), JobTitle = r.JobTitle!.Trim(), Email = r.Email!.Trim().ToLowerInvariant(), Phone = r.Phone.OrNull() });
            db.Log(me, "Client", id, $"Added the contact {r.Name.Trim()} at {c.Name}");
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        api.MapDelete("/contacts/{id:int}", async (int id, AppDbContext db, ClaimsPrincipal me) =>
        {
            var contact = await db.Contacts.Include(x => x.Client).SingleOrDefaultAsync(x => x.Id == id);
            if (contact is null) return Auth.Problem(404, "This contact does not exist any more.");
            if (!MayEdit(me, contact.Client)) return Auth.Problem(403, "This client belongs to another consultant.");
            db.Remove(contact);
            db.Log(me, "Client", contact.ClientId, $"Removed the contact {contact.Name} at {contact.Client.Name}");
            await db.SaveChangesAsync();
            return Results.NoContent();
        });
    }

    public static bool MayEdit(ClaimsPrincipal me, Client c) => me.IsManager() || (me.IsInRole(nameof(Role.Consultant)) && c.OwnerId == me.UserId());

    public static async Task<(Client? Client, IResult? No)> FindAsync(int id, AppDbContext db, ClaimsPrincipal me)
    {
        var c = await db.Clients.SingleOrDefaultAsync(x => x.Id == id);
        if (c is null) return (null, Auth.Problem(404, "This client does not exist."));
        return MayEdit(me, c) ? (c, null) : (null, Auth.Problem(403, "This client belongs to another consultant."));
    }

    private static async Task<IResult?> CheckAsync(ClientInput r, int id, int owner, AppDbContext db)
    {
        var errors = new List<string>();
        if (!r.Name.IsText(2, 120)) errors.Add("Enter a name.");
        if (!r.Industry.IsText(2, 60)) errors.Add("Enter an industry.");
        if (r.Location.OrNull() is { } place && !place.IsText(2, 60)) errors.Add("The location is too long.");
        if (r.Website.OrNull() is { } site && (site.Length > 160 || !Uri.TryCreate(site, UriKind.Absolute, out var url) || url.Scheme is not ("https" or "http"))) errors.Add("The website must start with https://.");
        if (r.PaymentDays is < 1 or > 120) errors.Add("Payment days must be from 1 to 120.");
        if (errors.Count > 0) return Auth.Problem(400, string.Join(" ", errors));
        if (!await db.Users.AnyAsync(x => x.Id == owner && x.Role == Role.Consultant)) return Auth.Problem(400, "Choose a consultant.");
        var name = r.Name!.Trim();
        return await db.Clients.AnyAsync(x => x.Name == name && x.Id != id) ? Auth.Problem(409, "A client with this name already exists.") : null;
    }

    private static string? Check(ContactInput r) =>
        !r.Name.IsText(2, 80) ? "Enter a name." : !r.JobTitle.IsText(2, 80) ? "Enter a job title."
        : r.Email?.Trim().ToLowerInvariant() is not { } email || !CandidateImport.IsEmail(email) ? "Enter a real email address."
        : !Candidates.IsPhone(r.Phone) ? "The phone number may have digits, spaces and a + at the start." : null;
}
