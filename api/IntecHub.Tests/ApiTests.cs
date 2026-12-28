using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using ClosedXML.Excel;
using IntecHub.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IntecHub.Tests;

/// <summary>The real API on a throwaway LocalDB database, deleted at the end.</summary>
public class ApiFactory : WebApplicationFactory<Program>
{
    private readonly string _database = "IntecHub_Test_" + Guid.NewGuid().ToString("N")[..8];
    private bool _started;

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        var server = Environment.GetEnvironmentVariable("TEST_SQL") ?? @"Server=(localdb)\MSSQLLocalDB;Trusted_Connection=True;TrustServerCertificate=True";
        _started = true;
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:Default", $"{server};Database={_database}");
        builder.UseSetting("Jwt:Key", new string('k', 48));
    }

    public async Task<HttpClient> SignInAsync(string name)
    {
        var client = CreateClient();
        var response = await client.PostAsJsonAsync("/api/auth/login", new { userName = name, password = $"{name}@intec" });
        response.EnsureSuccessStatusCode();
        var json = await response.Content.ReadFromJsonAsync<JsonElement>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", json.GetProperty("token").GetString());
        return client;
    }

    public virtual async Task<T> DbAsync<T>(Func<AppDbContext, Task<T>> work)
    {
        await using var scope = Services.CreateAsyncScope();
        return await work(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    public override async ValueTask DisposeAsync()
    {
        if (_started) await DbAsync(db => db.Database.EnsureDeletedAsync());
        await base.DisposeAsync();
        GC.SuppressFinalize(this);
    }
}

public class ApiTests(ApiFactory app) : IClassFixture<ApiFactory>
{
    private static async Task<JsonElement> Get(HttpClient client, string url) => await client.GetFromJsonAsync<JsonElement>(url);
    private static async Task<string> Message(HttpResponseMessage r) => (await r.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("message").GetString()!;

    [Theory] [InlineData("/api/dashboard")] [InlineData("/api/vacancies")] [InlineData("/api/reports/excel")] [InlineData("/api/team")] [InlineData("/api/options")]
    public async Task Nothing_is_open_without_signing_in(string url) =>
        Assert.Equal(HttpStatusCode.Unauthorized, (await app.CreateClient().GetAsync(url)).StatusCode);

    [Fact]
    public async Task Wrong_password_is_refused_and_tries_are_limited()
    {
        var client = app.CreateClient();
        Task<HttpResponseMessage> Try(string name) => client.PostAsJsonAsync("/api/auth/login", new { userName = name, password = "wrong" });
        Assert.Equal(HttpStatusCode.Unauthorized, (await Try("elise")).StatusCode);
        for (var i = 0; i < 7; i++) await Try("elise");
        Assert.Equal(HttpStatusCode.TooManyRequests, (await Try("elise")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Try("nobody")).StatusCode);
    }

    [Fact]
    public async Task Dashboard_equals_the_raw_tables()
    {
        var data = await Get(await app.SignInAsync("amara"), "/api/dashboard?range=12m");
        var (from, to) = (DateOnly.Parse(data.GetProperty("period").GetProperty("from").GetString()!), DateOnly.Parse(data.GetProperty("period").GetProperty("to").GetString()!));
        var placed = await app.DbAsync(db => db.Submissions.Where(x => x.Stage == Stage.Placed && x.PlacedOn >= from && x.PlacedOn <= to).ToListAsync());
        var fees = data.GetProperty("now").GetProperty("fees").GetDecimal();
        Assert.True(placed.Count > 50);
        Assert.Equal(placed.Sum(x => x.Fee), fees);
        Assert.Equal(placed.Count, data.GetProperty("now").GetProperty("placements").GetInt32());
        Assert.Equal(fees, data.GetProperty("trend").EnumerateArray().Sum(x => x.GetProperty("value").GetDecimal()));
        Assert.Equal(fees, data.GetProperty("consultants").EnumerateArray().Sum(x => x.GetProperty("fees").GetDecimal()));
        Assert.Equal(fees, data.GetProperty("areas").EnumerateArray().Sum(x => x.GetProperty("amount").GetDecimal()));
    }

    [Fact]
    public async Task Made_up_history_follows_the_rules()
    {
        var bad = await app.DbAsync(async db => (await db.Submissions.Include(x => x.Vacancy).ToListAsync()).Count(s =>
            s.SubmittedOn < s.Vacancy.OpenedOn || s.InterviewOn < s.SubmittedOn || s.OfferOn < s.InterviewOn || s.PlacedOn < s.OfferOn || s.SubmittedOn > s.Vacancy.ClosedOn
            || s.InterviewOn > s.Vacancy.ClosedOn || (s.Vacancy.Status != VacancyStatus.Open && s.Stage is not (Stage.Placed or Stage.Rejected)) || (s.Stage == Stage.Rejected) != (s.RejectedOn != null)));
        Assert.Equal(0, bad);
    }

    [Fact]
    public async Task Excel_has_every_placement()
    {
        var client = await app.SignInAsync("tomas");
        var report = await Get(client, "/api/reports?from=2026-01-01&to=2026-06-30");
        using var book = new XLWorkbook(await client.GetStreamAsync("/api/reports/excel?from=2026-01-01&to=2026-06-30"));
        var sheet = book.Worksheet("Placements");
        var count = report.GetProperty("totals").GetProperty("placements").GetInt32();
        Assert.Equal(count + 1, sheet.LastRowUsed()!.RowNumber());
        Assert.Equal(report.GetProperty("totals").GetProperty("fees").GetDecimal(), Enumerable.Range(2, count).Sum(i => (decimal)sheet.Cell(i, 10).GetDouble()));
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/reports?from=2026-06-30&to=2026-01-01")).StatusCode);
    }

    [Fact]
    public async Task Vacancy_numbers_list_and_Excel_agree()
    {
        var client = await app.SignInAsync("tomas");
        const string filter = "type=Contract&from=2026-01-01&to=2026-06-30";
        var counts = await Get(client, $"/api/vacancies/counts?{filter}");
        var total = 0;
        foreach (var status in new[] { "Open", "Filled", "Closed" })
        {
            var expected = await app.DbAsync(db => db.Vacancies.CountAsync(x => x.Type == JobType.Contract && x.OpenedOn >= new DateOnly(2026, 1, 1) && x.OpenedOn <= new DateOnly(2026, 6, 30) && x.Status == Enum.Parse<VacancyStatus>(status)));
            Assert.Equal(expected, counts.GetProperty(status.ToLowerInvariant()).GetInt32());
            Assert.Equal(expected, (await Get(client, $"/api/vacancies?{filter}&status={status}")).GetProperty("total").GetInt32());
            total += expected;
        }
        Assert.True(total > 0);
        using var book = new XLWorkbook(await client.GetStreamAsync($"/api/vacancies/excel?{filter}"));
        Assert.Equal(total, book.Worksheet("Vacancies").RowsUsed().Count() - 1);
        var most = (await Get(client, "/api/vacancies?sort=MostCandidates")).GetProperty("items").EnumerateArray().Select(x => x.GetProperty("candidates").GetInt32()).ToArray();
        Assert.Equal(most.OrderDescending(), most);
    }

    [Theory] [InlineData("Available")] [InlineData("InProcess")] [InlineData("Placed")]
    public async Task Candidate_state_is_the_same_in_the_list_and_on_the_profile(string state)
    {
        var client = await app.SignInAsync("jonas");
        var list = await Get(client, $"/api/candidates?state={state}");
        var counts = await Get(client, "/api/candidates/counts");
        Assert.Equal(list.GetProperty("total").GetInt32(), counts.GetProperty(char.ToLowerInvariant(state[0]) + state[1..]).GetInt32());
        var first = list.GetProperty("items")[0].GetProperty("id").GetInt32();
        Assert.Equal(state, (await Get(client, $"/api/candidates/{first}")).GetProperty("state").GetString());
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/candidates/99999999")).StatusCode);
    }

    [Fact]
    public async Task Whole_path_from_vacancy_to_placement()
    {
        var sara = await app.SignInAsync("sara");
        var options = await Get(sara, "/api/options");
        object New(int payTo) => new { title = "Test Engineer", clientId = options.GetProperty("clients")[0].GetProperty("id").GetInt32(), type = "Contract", area = "Data & BI", location = "London", workplace = "Remote", payFrom = 340, payTo, months = 3 };
        Assert.Equal(HttpStatusCode.BadRequest, (await sara.PostAsJsonAsync("/api/vacancies", New(100))).StatusCode);
        var id = (await (await sara.PostAsJsonAsync("/api/vacancies", New(360))).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetInt32();
        var people = (await Get(sara, "/api/candidates")).GetProperty("items").EnumerateArray().Select(x => x.GetProperty("id").GetInt32()).ToArray();

        // A resourcer may put people forward, but not move them. Another consultant may do neither.
        var (jonas, imran) = (await app.SignInAsync("jonas"), await app.SignInAsync("imran"));
        Assert.Equal(HttpStatusCode.NoContent, (await jonas.PostAsJsonAsync($"/api/vacancies/{id}/submissions", new { candidateId = people[0] })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await jonas.PostAsJsonAsync($"/api/vacancies/{id}/submissions", new { candidateId = people[0] })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await imran.PostAsJsonAsync($"/api/vacancies/{id}/submissions", new { candidateId = people[1] })).StatusCode);
        await jonas.PostAsJsonAsync($"/api/vacancies/{id}/submissions", new { candidateId = people[1] });

        async Task<JsonElement> Card() => (await Get(sara, $"/api/vacancies/{id}")).GetProperty("cards").EnumerateArray().Single(x => x.GetProperty("candidateId").GetInt32() == people[0]);
        async Task<HttpResponseMessage> Move(HttpClient who, string stage, string? version = null, decimal? pay = null)
        {
            var card = await Card();
            return await who.PostAsJsonAsync($"/api/submissions/{card.GetProperty("id").GetInt32()}/move", new { stage, agreedPay = pay, version = version ?? card.GetProperty("version").GetString() });
        }
        var old = (await Card()).GetProperty("version").GetString();
        Assert.Equal(HttpStatusCode.Forbidden, (await Move(jonas, "Interview")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Move(imran, "Interview")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Move(sara, "Placed", pay: 340)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await Move(sara, "Interview")).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await Move(sara, "Offer", old)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await Move(sara, "Offer")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await Move(sara, "Placed", pay: 340)).StatusCode);

        var done = await Get(sara, $"/api/vacancies/{id}");
        Assert.Equal("Filled", done.GetProperty("status").GetString());
        Assert.Equal(3_600m, (await Card()).GetProperty("fee").GetDecimal());
        Assert.Equal(["Placed", "Rejected"], done.GetProperty("cards").EnumerateArray().Select(x => x.GetProperty("stage").GetString()!).Order());
    }

    [Fact]
    public async Task Upload_checks_saves_and_then_knows_the_duplicates()
    {
        var priya = await app.SignInAsync("priya");
        MultipartFormDataContent File() => new() { { new StringContent("FirstName,LastName,Email,JobTitle,Area,Location\nNew,Person,new.person@example.com,Tester,Data & BI,London\nBad,Row,nope,Tester,Data & BI,London\n"), "file", "people.csv" } };
        var preview = await (await priya.PostAsync("/api/imports/candidates/check", File())).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal((1, 1), (preview.GetProperty("valid").GetInt32(), preview.GetProperty("rejectedCount").GetInt32()));
        Assert.Equal(0, await app.DbAsync(db => db.Candidates.CountAsync(x => x.Email == "new.person@example.com")));
        Assert.Equal(HttpStatusCode.OK, (await priya.PostAsync("/api/imports/candidates", File())).StatusCode);
        Assert.Equal(1, await app.DbAsync(db => db.Candidates.CountAsync(x => x.Email == "new.person@example.com")));
        Assert.Equal("No row can be saved.", await Message(await priya.PostAsync("/api/imports/candidates", File())));
        Assert.Equal(HttpStatusCode.Forbidden, (await (await app.SignInAsync("sara")).PostAsync("/api/imports/candidates", File())).StatusCode);
    }

    [Fact]
    public async Task Switching_an_account_off_ends_its_session_at_once()
    {
        var (rohan, leila) = (await app.SignInAsync("rohan"), await app.SignInAsync("leila"));
        Assert.Equal(HttpStatusCode.Forbidden, (await leila.GetAsync("/api/team")).StatusCode);
        int Id(JsonElement team, string name) => team.EnumerateArray().Single(x => x.GetProperty("userName").GetString() == name).GetProperty("id").GetInt32();
        var team = await Get(rohan, "/api/team");
        Assert.Equal(HttpStatusCode.BadRequest, (await rohan.PatchAsJsonAsync($"/api/team/{Id(team, "rohan")}", new { isActive = false })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await rohan.PatchAsJsonAsync($"/api/team/{Id(team, "leila")}", new { isActive = false })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await leila.GetAsync("/api/dashboard")).StatusCode);
    }
}
