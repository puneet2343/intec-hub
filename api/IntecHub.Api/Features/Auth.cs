using System.Security.Claims;
using System.Text;
using IntecHub.Api.Data;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace IntecHub.Api.Features;

public record LoginRequest(string? UserName, string? Password);
public record Person(int Id, string UserName, string Name, string JobTitle, Role Role);
public record LoginResponse(string Token, DateTime ExpiresAtUtc, Person User);

public static class Auth
{
    public const string Issuer = "intec-hub";
    public static readonly TimeSpan Lifetime = TimeSpan.FromHours(8);
    private const int MaxTries = 8;

    private static readonly PasswordHasher<User> Hasher = new();
    private static readonly User Nobody = new() { UserName = "", FirstName = "", LastName = "", JobTitle = "" };
    private static readonly string NobodyHash = Hasher.HashPassword(Nobody, Guid.NewGuid().ToString());

    public static int UserId(this ClaimsPrincipal user) => int.Parse(user.FindFirstValue(JwtRegisteredClaimNames.Sub)!);

    public static SymmetricSecurityKey Key(IConfiguration config)
    {
        var key = config["Jwt:Key"];
        return key is { Length: >= 32 } ? new(Encoding.UTF8.GetBytes(key)) : throw new InvalidOperationException("Set Jwt:Key to at least 32 random characters.");
    }

    public static void AddTokenLogin(this IServiceCollection services, IConfiguration config)
    {
        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
        {
            o.MapInboundClaims = false;
            o.TokenValidationParameters = new()
            {
                ValidIssuer = Issuer, ValidAudience = Issuer, IssuerSigningKey = Key(config), RoleClaimType = "role", NameClaimType = "name",
                ClockSkew = TimeSpan.FromSeconds(30),
            };
            // A token alone is not enough: the account must still be active, with the same role and the same password.
            o.Events = new()
            {
                OnTokenValidated = async context =>
                {
                    var db = context.HttpContext.RequestServices.GetRequiredService<AppDbContext>();
                    var (id, role) = (context.Principal!.UserId(), Enum.Parse<Role>(context.Principal!.FindFirstValue("role")!));
                    var version = int.TryParse(context.Principal!.FindFirstValue("ver"), out var v) ? v : -1;
                    if (!await db.Users.AnyAsync(x => x.Id == id && x.IsActive && x.Role == role && x.SessionVersion == version)) context.Fail("Account changed");
                },
            };
        });
        services.AddAuthorizationBuilder()
            .SetFallbackPolicy(new Microsoft.AspNetCore.Authorization.AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());
    }

    public static void MapAuth(this IEndpointRouteBuilder api)
    {
        api.MapPost("/auth/login", async (LoginRequest request, AppDbContext db, IConfiguration config, IMemoryCache cache, TimeProvider clock, IServiceProvider services) =>
        {
            var name = (request.UserName ?? "").Trim().ToLowerInvariant();
            var password = request.Password ?? "";
            if (name.Length is 0 or > 40 || password.Length is 0 or > 200) return Problem(400, "Enter your user name and password.");

            // The web app calls from one address for everybody, so tries are counted per user name (in the demo also per visitor).
            var counter = $"login:{services.GetService<DemoVisitor>()?.Id}:{name}";
            var tries = cache.GetOrCreate(counter, e => { e.AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(1); return new Counter(); })!;
            if (Interlocked.Increment(ref tries.Value) > MaxTries) return Problem(429, "Too many tries. Please wait one minute.");

            var user = await db.Users.AsNoTracking().SingleOrDefaultAsync(x => x.UserName == name && x.IsActive);
            // Always check a hash, so an unknown name takes as long to answer as a wrong password.
            if (Hasher.VerifyHashedPassword(user ?? Nobody, user?.PasswordHash ?? NobodyHash, password) == PasswordVerificationResult.Failed || user is null)
                return Problem(401, "The user name or password is wrong.");

            cache.Remove(counter);
            db.Add(new AuditEntry { AtUtc = clock.GetUtcNow().UtcDateTime, UserName = user.UserName, Area = "Account", EntityId = user.Id, Text = "Signed in" });
            await db.SaveChangesAsync();
            return Results.Ok(Token(user, config, clock));
        }).AllowAnonymous();

        api.MapGet("/auth/me", async (ClaimsPrincipal me, AppDbContext db) => ToPerson(await db.Users.AsNoTracking().SingleAsync(x => x.Id == me.UserId())));
    }

    public static bool IsPassword(User user, string password) => Hasher.VerifyHashedPassword(user, user.PasswordHash, password) != PasswordVerificationResult.Failed;

    public static void SetPassword(User user, string password)
    {
        user.PasswordHash = Hasher.HashPassword(user, password);
        user.SessionVersion++;
    }

    public static LoginResponse Token(User user, IConfiguration config, TimeProvider clock)
    {
        var expires = clock.GetUtcNow().UtcDateTime.Add(Lifetime);
        var token = new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Issuer = Issuer, Audience = Issuer, Expires = expires, SigningCredentials = new(Key(config), SecurityAlgorithms.HmacSha256),
            Claims = new Dictionary<string, object> { ["sub"] = user.Id.ToString(), ["name"] = user.UserName, ["role"] = user.Role.ToString(), ["ver"] = user.SessionVersion.ToString() },
        });
        return new LoginResponse(token, expires, ToPerson(user));
    }

    public static Person ToPerson(User x) => new(x.Id, x.UserName, $"{x.FirstName} {x.LastName}", x.JobTitle, x.Role);
    public static IResult Problem(int status, string message) => Results.Json(new { message }, statusCode: status);

    private sealed class Counter { public int Value; }
}
