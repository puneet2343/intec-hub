using System.Globalization;
using System.Text.Json.Serialization;
using IntecHub.Api.Data;
using IntecHub.Api.Features;
using Microsoft.EntityFrameworkCore;

CultureInfo.DefaultThreadCurrentCulture = CultureInfo.DefaultThreadCurrentUICulture = CultureInfo.InvariantCulture;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = 6 * 1024 * 1024);
// The online demo has no SQL Server: every visitor gets a small file of made-up data. Everything else is the same.
var demo = builder.Configuration.GetValue<bool>("Demo:Enabled");
if (demo)
{
    builder.Services.AddSingleton<DemoStore>().AddScoped<DemoVisitor>();
    builder.Services.AddDbContext<AppDbContext>((services, o) => o.UseDemoFile(services.GetRequiredService<DemoVisitor>().File));
}
else builder.Services.AddDbContext<AppDbContext>(o => o.UseSqlServer(builder.Configuration.GetConnectionString("Default")));
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddMemoryCache();
builder.Services.AddScoped<ReportQueries>();
builder.Services.AddTokenLogin(builder.Configuration);
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.Converters.Add(new JsonStringEnumConverter()));
builder.Services.AddProblemDetails();

var app = builder.Build();
app.UseExceptionHandler();
if (demo) app.Use(app.Services.GetRequiredService<DemoStore>().RunAsync);
app.UseRouting(); // after the demo, which may put back the real method of a request
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/health", () => "ok").AllowAnonymous();
var api = app.MapGroup("/api");
api.MapAuth();
api.MapReports();
api.MapVacancies();
api.MapCandidates();
api.MapImports();
api.MapCandidateFiles();
api.MapClients();
api.MapInterviews();
api.MapWork();
api.MapMoney();
api.MapAccounts();
api.MapQuality();
api.MapShare();

await using (var scope = app.Services.CreateAsyncScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var today = app.Services.GetRequiredService<TimeProvider>().Today();
    if (demo) await app.Services.GetRequiredService<DemoStore>().PrepareAsync(db, today);
    else
    {
        await db.Database.MigrateAsync();
        await SeedData.EnsureSeededAsync(db, today);
    }
}

app.Run();

public static class Clock
{
    private static readonly TimeZoneInfo London = TimeZoneInfo.FindSystemTimeZoneById("Europe/London");

    /// <summary>Today in the UK, wherever the server is.</summary>
    public static DateOnly Today(this TimeProvider clock) => DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(clock.GetUtcNow(), London).DateTime);

    /// <summary>A UK wall clock time as UTC, with summer time.</summary>
    public static DateTime ToUtc(DateOnly day, TimeOnly time)
    {
        var local = day.ToDateTime(time);
        return TimeZoneInfo.ConvertTimeToUtc(London.IsInvalidTime(local) ? local.AddHours(1) : local, London);
    }

    /// <summary>The UTC moment at which this day starts in the UK.</summary>
    public static DateTime StartUtc(this DateOnly day) => ToUtc(day, TimeOnly.MinValue);
}

public partial class Program;
