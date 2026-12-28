using System.Security.Claims;
using IntecHub.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace IntecHub.Api.Features;

/// <summary>Small helpers that several features share.</summary>
public static class Common
{
    /// <summary>Directors and operations look after the work of everybody.</summary>
    public static bool IsManager(this ClaimsPrincipal me) => me.IsInRole(nameof(Role.Director)) || me.IsInRole(nameof(Role.Operations));

    public static string? OrNull(this string? text) => string.IsNullOrWhiteSpace(text) ? null : text.Trim();

    /// <summary>Text of a given length. Text that starts like a formula is refused, because Excel would run it in an export.</summary>
    public static bool IsText(this string? text, int min, int max) =>
        text?.Trim() is { } t && t.Length >= min && t.Length <= max && (t.Length == 0 || t[0] is not ('=' or '+' or '-' or '@'));

    /// <summary>Adds a line to the activity log. It is saved together with the change itself, or not at all.</summary>
    public static void Log(this AppDbContext db, ClaimsPrincipal me, string area, int? id, string text) =>
        db.Add(new AuditEntry { AtUtc = DateTime.UtcNow, UserName = me.Identity!.Name!, Area = area, EntityId = id, Text = text.Length > 300 ? text[..300] : text });

    /// <summary>For a new row, whose number is only known after saving.</summary>
    public static async Task AddAndLogAsync<T>(this AppDbContext db, ClaimsPrincipal me, T row, string area, Func<T, int> id, string text) where T : class
    {
        await using var transaction = await db.Database.BeginTransactionAsync();
        db.Add(row);
        await db.SaveChangesAsync();
        db.Log(me, area, id(row), text);
        await db.SaveChangesAsync();
        await transaction.CommitAsync();
    }

    public static async Task SetSkillsAsync(this AppDbContext db, List<Skill> current, int[]? ids)
    {
        var wanted = await db.Skills.Where(x => (ids ?? Array.Empty<int>()).Contains(x.Id)).ToListAsync();
        current.RemoveAll(x => !wanted.Contains(x));
        current.AddRange(wanted.Except(current).ToList());
    }

    public static async Task<Page<T>> PageAsync<T>(this IQueryable<T> query, int page, int size = 10)
    {
        page = Math.Clamp(page, 1, 100_000);
        return new Page<T>(await query.Skip((page - 1) * size).Take(size).ToListAsync(), await query.CountAsync(), page, size);
    }
}
