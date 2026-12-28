using System.Security.Claims;
using System.Text.RegularExpressions;
using IntecHub.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace IntecHub.Api.Features;

public record TeamRow(int Id, string UserName, string Name, string FirstName, string LastName, string JobTitle, Role Role, bool IsActive, decimal MonthlyTarget);
public record ActiveRequest(bool IsActive);
public record PasswordRequest(string? Current, string? Next);
public record NewUser(string? UserName, string? FirstName, string? LastName, string? JobTitle, Role Role, decimal MonthlyTarget, string? Password);
public record UserInput(string? FirstName, string? LastName, string? JobTitle, Role Role, decimal MonthlyTarget);
public record ResetRequest(string? Password);
public record LogRow(int Id, DateTime AtUtc, string UserName, string Area, int? EntityId, string Text);

/// <summary>Own password, accounts of the team, and the activity log.</summary>
public static partial class Accounts
{
    private const string WeakPassword = "The new password needs at least 10 characters.";

    public static void MapAccounts(this IEndpointRouteBuilder api)
    {
        api.MapPost("/auth/password", async (PasswordRequest r, AppDbContext db, IConfiguration config, ClaimsPrincipal me, TimeProvider clock) =>
        {
            var user = await db.Users.SingleAsync(x => x.Id == me.UserId());
            if (!Auth.IsPassword(user, r.Current ?? "")) return Auth.Problem(400, "Your current password is wrong.");
            if (!IsStrong(r.Next)) return Auth.Problem(400, WeakPassword);
            if (r.Next == r.Current) return Auth.Problem(400, "The new password is the same as the old one.");
            Auth.SetPassword(user, r.Next!);
            db.Log(me, "Account", user.Id, "Changed the own password");
            await db.SaveChangesAsync();
            // Every other session has ended. This one gets a new token.
            return Results.Ok(Auth.Token(user, config, clock));
        });

        var directors = api.MapGroup("").RequireAuthorization(p => p.RequireRole(nameof(Role.Director)));

        directors.MapGet("/team", async (AppDbContext db) => await db.Users.OrderBy(x => x.Id)
            .Select(x => new TeamRow(x.Id, x.UserName, x.FirstName + " " + x.LastName, x.FirstName, x.LastName, x.JobTitle, x.Role, x.IsActive, x.MonthlyTarget)).ToListAsync());

        directors.MapPost("/team", async (NewUser r, AppDbContext db, ClaimsPrincipal me) =>
        {
            var name = (r.UserName ?? "").Trim().ToLowerInvariant();
            if (!UserNamePattern().IsMatch(name)) return Auth.Problem(400, "The user name needs 2 to 40 small letters, digits or dots.");
            if (Check(new(r.FirstName, r.LastName, r.JobTitle, r.Role, r.MonthlyTarget)) is { } error) return Auth.Problem(400, error);
            if (!IsStrong(r.Password)) return Auth.Problem(400, WeakPassword);
            if (await db.Users.AnyAsync(x => x.UserName == name)) return Auth.Problem(409, "This user name is already taken.");
            var user = new User { UserName = name, FirstName = r.FirstName!.Trim(), LastName = r.LastName!.Trim(), JobTitle = r.JobTitle!.Trim(), Role = r.Role, MonthlyTarget = r.Role == Role.Consultant ? r.MonthlyTarget : 0 };
            Auth.SetPassword(user, r.Password!);
            await db.AddAndLogAsync(me, user, "Account", x => x.Id, $"Added the account {name}, {r.Role}");
            return Results.Created($"/api/team/{user.Id}", new { user.Id });
        });

        directors.MapPut("/team/{id:int}", async (int id, UserInput r, AppDbContext db, ClaimsPrincipal me) =>
        {
            if (Check(r) is { } error) return Auth.Problem(400, error);
            var user = await db.Users.SingleOrDefaultAsync(x => x.Id == id);
            if (user is null) return Auth.Problem(404, "This account does not exist.");
            if (id == me.UserId() && r.Role != Role.Director) return Auth.Problem(400, "You cannot take the director role away from yourself.");
            if (user.Role == Role.Consultant && r.Role != Role.Consultant && await db.Vacancies.AnyAsync(x => x.ConsultantId == id && x.Status == VacancyStatus.Open))
                return Auth.Problem(409, "This person still has open vacancies. Give them to another consultant first.");
            (user.FirstName, user.LastName, user.JobTitle, user.Role, user.MonthlyTarget) = (r.FirstName!.Trim(), r.LastName!.Trim(), r.JobTitle!.Trim(), r.Role, r.Role == Role.Consultant ? r.MonthlyTarget : 0);
            db.Log(me, "Account", id, $"Changed the account {user.UserName}");
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        directors.MapPatch("/team/{id:int}", async (int id, ActiveRequest r, AppDbContext db, ClaimsPrincipal me) =>
        {
            // You cannot lock yourself out, so there is always at least one working director.
            if (id == me.UserId()) return Auth.Problem(400, "You cannot switch off your own account.");
            var user = await db.Users.SingleOrDefaultAsync(x => x.Id == id);
            if (user is null) return Auth.Problem(404, "This account does not exist.");
            user.IsActive = r.IsActive;
            db.Log(me, "Account", id, $"Switched {user.UserName} {(r.IsActive ? "on" : "off")}");
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        directors.MapPost("/team/{id:int}/password", async (int id, ResetRequest r, AppDbContext db, ClaimsPrincipal me) =>
        {
            if (id == me.UserId()) return Auth.Problem(400, "Change your own password in your settings.");
            if (!IsStrong(r.Password)) return Auth.Problem(400, WeakPassword);
            var user = await db.Users.SingleOrDefaultAsync(x => x.Id == id);
            if (user is null) return Auth.Problem(404, "This account does not exist.");
            Auth.SetPassword(user, r.Password!);
            db.Log(me, "Account", id, $"Set a new password for {user.UserName}");
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        directors.MapGet("/log", async (AppDbContext db, string? area, string? q, int page = 1) =>
        {
            var query = db.AuditEntries.AsQueryable();
            if (!string.IsNullOrEmpty(area)) query = query.Where(x => x.Area == area);
            if (q?.Trim() is { Length: > 0 } text) query = query.Where(x => x.Text.Contains(text) || x.UserName.Contains(text));
            return await query.OrderByDescending(x => x.Id).Select(x => new LogRow(x.Id, x.AtUtc, x.UserName, x.Area, x.EntityId, x.Text)).PageAsync(page, 20);
        });
    }

    private static bool IsStrong(string? password) => password is { Length: >= 10 and <= 200 };

    private static string? Check(UserInput r) =>
        !r.FirstName.IsText(1, 40) || !r.LastName.IsText(1, 40) ? "Enter the first and the last name."
        : !r.JobTitle.IsText(2, 80) ? "Enter a job title."
        : !Enum.IsDefined(r.Role) ? "Choose a role."
        : r.MonthlyTarget is < 0 or > 1_000_000 ? "The target must be from 0 to 1,000,000." : null;

    [GeneratedRegex("^[a-z0-9][a-z0-9.]{1,39}$")] private static partial Regex UserNamePattern();
}
