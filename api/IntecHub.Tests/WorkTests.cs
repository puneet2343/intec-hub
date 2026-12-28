using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using IntecHub.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace IntecHub.Tests;

/// <summary>The daily work: people, clients, interviews, tasks, invoices, accounts and data quality.</summary>
public class WorkTests(ApiFactory app) : IClassFixture<ApiFactory>
{
    private static readonly DateOnly Today = TimeProvider.System.Today();
    private static async Task<JsonElement> Get(HttpClient client, string url) => await client.GetFromJsonAsync<JsonElement>(url);
    private static async Task<int> NewId(HttpResponseMessage r) { Assert.Equal(HttpStatusCode.Created, r.StatusCode); return (await r.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetInt32(); }
    private static void Is(HttpStatusCode code, HttpResponseMessage r) => Assert.Equal(code, r.StatusCode);

    private Task<int[]> Skills(params string[] names) => app.DbAsync(db => db.Skills.Where(x => names.Contains(x.Name)).Select(x => x.Id).ToArrayAsync());
    private static object Person(string email, int[]? skills = null, string first = "Test", string last = "Person", string? phone = "07700 900999") =>
        new { firstName = first, lastName = last, email, phone, jobTitle = "Quantum Tester", area = "Data & BI", location = "Leeds", availableFrom = Today, summary = "Good.", skillIds = skills ?? [] };

    /// <summary>A vacancy of Sara with one new candidate on it.</summary>
    private async Task<(HttpClient Sara, int Vacancy, int Candidate, int Submission)> StartAsync(string email, string type = "Permanent")
    {
        var sara = await app.SignInAsync("sara");
        var client = await app.DbAsync(db => db.Clients.Where(x => x.Owner.UserName == "sara").Select(x => x.Id).FirstAsync());
        var vacancy = await NewId(await sara.PostAsJsonAsync("/api/vacancies", new { title = "Quantum Tester", clientId = client, type, area = "Data & BI", location = "Leeds", workplace = "OnSite", payFrom = 300, payTo = 340, months = type == "Contract" ? 3 : (int?)null, skillIds = await Skills("SQL", "Power BI") }));
        var candidate = await NewId(await sara.PostAsJsonAsync("/api/candidates", Person(email, await Skills("SQL", "Power BI", "DAX"))));
        Is(HttpStatusCode.NoContent, await sara.PostAsJsonAsync($"/api/vacancies/{vacancy}/submissions", new { candidateId = candidate }));
        return (sara, vacancy, candidate, await app.DbAsync(db => db.Submissions.Where(x => x.VacancyId == vacancy).Select(x => x.Id).SingleAsync()));
    }
    private static object Slot(int day, string time = "10:00:00") => new { day = Today.AddDays(day), time, minutes = 60, kind = "Video", place = "https://meet.example.com/x" };

    [Theory]
    [InlineData("jonas", "/api/invoices", HttpStatusCode.Forbidden)] [InlineData("sara", "/api/invoices", HttpStatusCode.OK)]
    [InlineData("sara", "/api/quality", HttpStatusCode.Forbidden)] [InlineData("jonas", "/api/quality", HttpStatusCode.OK)]
    [InlineData("tomas", "/api/log", HttpStatusCode.Forbidden)] [InlineData("amara", "/api/log", HttpStatusCode.OK)]
    [InlineData("jonas", "/api/pipeline", HttpStatusCode.OK)] [InlineData("jonas", "/api/placements", HttpStatusCode.OK)] [InlineData("jonas", "/api/notices", HttpStatusCode.OK)]
    public async Task Each_role_sees_its_own_pages(string who, string url, HttpStatusCode expected) => Is(expected, await (await app.SignInAsync(who)).GetAsync(url));

    [Fact]
    public async Task Candidate_can_be_added_changed_found_and_matched()
    {
        var sara = await app.SignInAsync("sara");
        Is(HttpStatusCode.BadRequest, await sara.PostAsJsonAsync("/api/candidates", Person("not an email")));
        Is(HttpStatusCode.BadRequest, await sara.PostAsJsonAsync("/api/candidates", Person("a@example.com", first: "=cmd")));
        Is(HttpStatusCode.BadRequest, await sara.PostAsJsonAsync("/api/candidates", Person("a@example.com", phone: "call me")));
        var id = await NewId(await sara.PostAsJsonAsync("/api/candidates", Person("Match.Me@example.com", await Skills("SQL", "Power BI"), last: "Matchme")));
        Is(HttpStatusCode.Conflict, await sara.PostAsJsonAsync("/api/candidates", Person("match.me@example.com")));
        Is(HttpStatusCode.NoContent, await sara.PutAsJsonAsync($"/api/candidates/{id}", Person("match.me@example.com", await Skills("SQL"), last: "Matchme")));
        Assert.Equal(["SQL"], (await Get(sara, $"/api/candidates/{id}")).GetProperty("skills").EnumerateArray().Select(x => x.GetProperty("name").GetString()!));
        Assert.Contains((await Get(sara, "/api/search?q=matchme")).EnumerateArray(), x => x.GetProperty("id").GetInt32() == id && x.GetProperty("on").GetString() == "Candidate");

        await sara.PutAsJsonAsync($"/api/candidates/{id}", Person("match.me@example.com", await Skills("SQL", "Power BI"), last: "Matchme"));
        var (_, vacancy, onIt, _) = await StartAsync("already.on@example.com");
        var matches = (await Get(sara, $"/api/vacancies/{vacancy}/matches")).EnumerateArray().ToArray();
        var scores = matches.Select(x => x.GetProperty("score").GetInt32()).ToArray();
        Assert.Equal(scores.OrderDescending(), scores);
        Assert.Equal(100, matches.Single(x => x.GetProperty("id").GetInt32() == id).GetProperty("score").GetInt32()); // every skill, same title, same place
        Assert.All(matches, x => Assert.Equal(x.GetProperty("score").GetInt32(), x.GetProperty("matching").GetArrayLength() * 70 / 2 + (x.GetProperty("sameTitle").GetBoolean() ? 20 : 0) + (x.GetProperty("near").GetBoolean() ? 10 : 0)));
        Assert.DoesNotContain(matches, x => x.GetProperty("id").GetInt32() == onIt);
    }

    [Fact]
    public async Task Cv_must_be_a_real_document()
    {
        var jonas = await app.SignInAsync("jonas");
        var id = await NewId(await jonas.PostAsJsonAsync("/api/candidates", Person("cv@example.com")));
        async Task<HttpResponseMessage> Upload(string name, string content) { var form = new MultipartFormDataContent { { new ByteArrayContent(System.Text.Encoding.ASCII.GetBytes(content)), "file", name } }; return await jonas.PostAsync($"/api/candidates/{id}/cv", form); }
        Is(HttpStatusCode.BadRequest, await Upload("cv.pdf", "MZ this is a program"));
        Is(HttpStatusCode.NoContent, await Upload("cv.pdf", "%PDF-1.7 hello"));
        Is(HttpStatusCode.NoContent, await Upload("newer.pdf", "%PDF-1.7 newer"));
        var file = await jonas.GetAsync($"/api/candidates/{id}/cv");
        Assert.Equal(("%PDF-1.7 newer", "application/pdf"), (await file.Content.ReadAsStringAsync(), file.Content.Headers.ContentType!.MediaType));
        Is(HttpStatusCode.NoContent, await jonas.DeleteAsync($"/api/candidates/{id}/cv"));
        Is(HttpStatusCode.NotFound, await jonas.GetAsync($"/api/candidates/{id}/cv"));
    }

    [Fact]
    public async Task Interview_from_plan_to_result()
    {
        var (sara, vacancy, candidate, submission) = await StartAsync("interview@example.com");
        var imran = await app.SignInAsync("imran");
        Is(HttpStatusCode.Forbidden, await imran.PostAsJsonAsync($"/api/submissions/{submission}/interviews", Slot(3)));
        Is(HttpStatusCode.BadRequest, await sara.PostAsJsonAsync($"/api/submissions/{submission}/interviews", Slot(-1)));
        Is(HttpStatusCode.NoContent, await sara.PostAsJsonAsync($"/api/submissions/{submission}/interviews", Slot(3)));
        Is(HttpStatusCode.Conflict, await sara.PostAsJsonAsync($"/api/submissions/{submission}/interviews", Slot(3, "10:30:00"))); // the same person cannot be in two places
        Is(HttpStatusCode.NoContent, await sara.PostAsJsonAsync($"/api/submissions/{submission}/interviews", Slot(3, "11:00:00")));

        var card = (await Get(sara, "/api/pipeline")).EnumerateArray().Single(x => x.GetProperty("id").GetInt32() == submission);
        Assert.Equal("Interview", card.GetProperty("stage").GetString());
        var rows = (await Get(sara, $"/api/interviews?vacancy={vacancy}")).EnumerateArray().ToArray();
        Assert.Equal(2, rows.Length);
        var first = rows[0].GetProperty("id").GetInt32();
        Is(HttpStatusCode.Conflict, await sara.PostAsJsonAsync($"/api/interviews/{first}/done", new { rating = 5 })); // it has not started
        await app.DbAsync(db => db.Interviews.Where(x => x.Id == first).ExecuteUpdateAsync(s => s.SetProperty(x => x.StartsAtUtc, DateTime.UtcNow.AddHours(-1))));
        Is(HttpStatusCode.BadRequest, await sara.PostAsJsonAsync($"/api/interviews/{first}/done", new { rating = 6 }));
        Is(HttpStatusCode.NoContent, await sara.PostAsJsonAsync($"/api/interviews/{first}/done", new { rating = 4, feedback = "Good" }));

        // Closing the vacancy cancels what is still planned, and reopening does not bring it back.
        Is(HttpStatusCode.Forbidden, await imran.PostAsJsonAsync($"/api/vacancies/{vacancy}/close", new { reason = "Not mine" }));
        Is(HttpStatusCode.NoContent, await sara.PostAsJsonAsync($"/api/vacancies/{vacancy}/close", new { reason = "Budget stopped" }));
        Assert.Equal(["Done", "Cancelled"], (await Get(sara, $"/api/interviews?candidate={candidate}")).EnumerateArray().Select(x => x.GetProperty("status").GetString()!));
        Is(HttpStatusCode.NoContent, await sara.PostAsync($"/api/vacancies/{vacancy}/reopen", null));
        Assert.Equal("Open", (await Get(sara, $"/api/vacancies/{vacancy}")).GetProperty("status").GetString());
    }

    [Fact]
    public async Task Placement_makes_invoices_that_only_managers_can_send()
    {
        var (sara, vacancy, _, submission) = await StartAsync("money@example.com", "Contract");
        foreach (var stage in new[] { "Interview", "Offer", "Placed" })
        {
            var version = (await Get(sara, $"/api/vacancies/{vacancy}")).GetProperty("cards")[0].GetProperty("version").GetString();
            Is(HttpStatusCode.NoContent, await sara.PostAsJsonAsync($"/api/submissions/{submission}/move", new { stage, version, agreedPay = 340, startsOn = Today.AddDays(7) }));
        }
        var ids = await app.DbAsync(db => db.Invoices.Where(x => x.SubmissionId == submission).OrderBy(x => x.IssuedOn).Select(x => x.Id).ToArrayAsync());
        Assert.Equal(3, ids.Length);
        var invoice = await Get(sara, $"/api/invoices/{ids[0]}");
        Assert.Equal((1_200m, 240m, 1_440m), (invoice.GetProperty("amount").GetDecimal(), invoice.GetProperty("vat").GetDecimal(), invoice.GetProperty("total").GetDecimal()));
        Assert.StartsWith("INV-1", invoice.GetProperty("number").GetString());

        var (tomas, imran) = (await app.SignInAsync("tomas"), await app.SignInAsync("imran"));
        Is(HttpStatusCode.NotFound, await imran.GetAsync($"/api/invoices/{ids[0]}")); // somebody else's
        Is(HttpStatusCode.Forbidden, await sara.PostAsync($"/api/invoices/{ids[0]}/send", null));
        Is(HttpStatusCode.Conflict, await tomas.PostAsync($"/api/invoices/{ids[0]}/pay", null));
        Is(HttpStatusCode.NoContent, await tomas.PostAsync($"/api/invoices/{ids[0]}/send", null));
        Is(HttpStatusCode.NoContent, await tomas.PostAsync($"/api/invoices/{ids[0]}/pay", null));
        Assert.Equal("Paid", (await Get(tomas, $"/api/invoices/{ids[0]}")).GetProperty("status").GetString());
        Assert.Contains((await Get(sara, "/api/placements?view=Starting&q=Quantum")).GetProperty("items").EnumerateArray(), x => x.GetProperty("id").GetInt32() == submission);
    }

    [Fact]
    public async Task Made_up_invoices_add_up_to_the_fees()
    {
        var placed = await app.DbAsync(db => db.Submissions.Where(x => x.Stage == Stage.Placed).Select(x => new { Fee = x.Fee!.Value, Billed = x.Invoices.Sum(i => i.Amount) }).ToListAsync());
        Assert.NotEmpty(placed);
        Assert.All(placed, x => Assert.Equal(x.Fee, Math.Round(x.Billed, 2)));
        Assert.Equal(placed.Sum(x => x.Fee), await app.DbAsync(db => db.Invoices.SumAsync(x => x.Amount)));
        var tomas = await app.SignInAsync("tomas");
        var totals = await Get(tomas, "/api/invoices/totals");
        Assert.Equal((await Get(tomas, "/api/invoices")).GetProperty("total").GetInt32(), new[] { "draft", "sent", "overdue", "paid" }.Sum(x => totals.GetProperty(x).GetProperty("count").GetInt32()));
        Is(HttpStatusCode.OK, await tomas.GetAsync("/api/invoices/excel?view=Overdue"));
    }

    [Fact]
    public async Task Vacancy_change_needs_the_newest_version()
    {
        var (sara, id, _, _) = await StartAsync("version@example.com");
        var v = await Get(sara, $"/api/vacancies/{id}");
        object Change(string title) => new { title, clientId = v.GetProperty("clientId").GetInt32(), type = "Permanent", area = "Data & BI", location = "Leeds", workplace = "Remote", payFrom = 40_000, payTo = 50_000, description = "New text", version = v.GetProperty("version").GetString() };
        Is(HttpStatusCode.Forbidden, await (await app.SignInAsync("jonas")).PutAsJsonAsync($"/api/vacancies/{id}", Change("Hacked")));
        Is(HttpStatusCode.NoContent, await sara.PutAsJsonAsync($"/api/vacancies/{id}", Change("Better title")));
        Is(HttpStatusCode.Conflict, await sara.PutAsJsonAsync($"/api/vacancies/{id}", Change("Old window")));
        Assert.Equal("Better title", (await Get(sara, $"/api/vacancies/{id}")).GetProperty("title").GetString());
    }

    [Fact]
    public async Task Client_contacts_and_a_private_link()
    {
        var tomas = await app.SignInAsync("tomas");
        var sara = await app.DbAsync(db => db.Users.Where(x => x.UserName == "sara").Select(x => x.Id).SingleAsync());
        object Company(string name, string site = "https://test.example.com") => new { name, industry = "Testing", website = site, paymentDays = 14, ownerId = sara };
        Is(HttpStatusCode.BadRequest, await tomas.PostAsJsonAsync("/api/clients", Company("Bad Site", "javascript:alert(1)")));
        var id = await NewId(await tomas.PostAsJsonAsync("/api/clients", Company("Test Company")));
        Is(HttpStatusCode.Conflict, await tomas.PostAsJsonAsync("/api/clients", Company("Test Company")));
        Is(HttpStatusCode.NoContent, await tomas.PostAsJsonAsync($"/api/clients/{id}/contacts", new { name = "Ann Smith", jobTitle = "HR", email = "ann@example.com" }));
        var imran = await app.SignInAsync("imran");
        Is(HttpStatusCode.Forbidden, await imran.PostAsJsonAsync($"/api/clients/{id}/share", new { days = 7 }));

        var busy = await app.DbAsync(db => db.Submissions.Where(x => x.Vacancy.Status == VacancyStatus.Open && x.Stage == Stage.Interview).Select(x => new { x.Vacancy.ClientId, x.Candidate.LastName, x.Candidate.Email }).FirstAsync());
        var token = (await (await tomas.PostAsJsonAsync($"/api/clients/{busy.ClientId}/share", new { days = 7 })).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString()!;
        Assert.Equal(0, await app.DbAsync(db => db.ShareLinks.CountAsync(x => x.TokenHash == token)));
        var guest = app.CreateClient();
        var page = await guest.GetStringAsync($"/api/public/share/{token}");
        Assert.Contains("vacancies", page);
        Assert.DoesNotContain(busy.Email, page);
        Assert.DoesNotContain($"{busy.LastName}\"", page); // only the first letter
        Is(HttpStatusCode.NotFound, await guest.GetAsync($"/api/public/share/{new string('0', 64)}"));
        var link = (await Get(tomas, $"/api/clients/{busy.ClientId}")).GetProperty("links")[0].GetProperty("id").GetInt32();
        Is(HttpStatusCode.NoContent, await tomas.DeleteAsync($"/api/share/{link}"));
        Is(HttpStatusCode.NotFound, await guest.GetAsync($"/api/public/share/{token}"));
    }

    [Fact]
    public async Task Tasks_and_notes_belong_to_people()
    {
        var (sara, imran) = (await app.SignInAsync("sara"), await app.SignInAsync("imran"));
        var user = await app.DbAsync(db => db.Users.Where(x => x.UserName == "sara").Select(x => x.Id).SingleAsync());
        Is(HttpStatusCode.BadRequest, await sara.PostAsJsonAsync("/api/tasks", new { title = "Too late", dueOn = Today.AddDays(-1) }));
        Is(HttpStatusCode.NoContent, await sara.PostAsJsonAsync("/api/tasks", new { title = "Call the test client", dueOn = Today, on = "Client", onId = 1 }));
        var before = (await Get(sara, $"/api/tasks/counts?assignee={user}")).GetProperty("today").GetInt32();
        var task = await app.DbAsync(db => db.Tasks.Where(x => x.Title == "Call the test client").Select(x => x.Id).SingleAsync());
        Is(HttpStatusCode.Forbidden, await imran.PatchAsJsonAsync($"/api/tasks/{task}", new { done = true }));
        Assert.Contains("Call the test client", await sara.GetStringAsync("/api/notices"));
        Is(HttpStatusCode.NoContent, await sara.PatchAsJsonAsync($"/api/tasks/{task}", new { done = true }));
        Assert.Equal(before - 1, (await Get(sara, $"/api/tasks/counts?assignee={user}")).GetProperty("today").GetInt32());

        Is(HttpStatusCode.NoContent, await sara.PostAsJsonAsync("/api/notes", new { on = "Client", id = 1, kind = "Call", text = "Talked about the budget" }));
        Is(HttpStatusCode.NotFound, await sara.PostAsJsonAsync("/api/notes", new { on = "Client", id = 99999, kind = "Call", text = "Nobody" }));
        var note = (await Get(sara, "/api/notes?on=Client&id=1")).EnumerateArray().First();
        Assert.Equal("Talked about the budget", note.GetProperty("text").GetString());
        Is(HttpStatusCode.Forbidden, await imran.DeleteAsync($"/api/notes/{note.GetProperty("id").GetInt32()}"));
        Is(HttpStatusCode.NoContent, await sara.DeleteAsync($"/api/notes/{note.GetProperty("id").GetInt32()}"));
    }

    [Fact]
    public async Task Duplicates_are_found_and_joined_without_losing_history()
    {
        var (sara, vacancy, second, _) = await StartAsync("double.two@example.com");
        await sara.PutAsJsonAsync($"/api/candidates/{second}", Person("double.two@example.com", await Skills("DAX"), "Dora", "Double", phone: null));
        var first = await NewId(await sara.PostAsJsonAsync("/api/candidates", Person("double.one@example.com", await Skills("SQL"), "Dora", "Double", "07700 900998")));
        var priya = await app.SignInAsync("priya");
        Assert.Contains((await Get(priya, "/api/quality")).GetProperty("duplicates").EnumerateArray(), g => g.EnumerateArray().Any(x => x.GetProperty("id").GetInt32() == first));
        var stranger = await app.DbAsync(db => db.Candidates.Where(x => x.LastName != "Double" && x.Phone != "07700 900998").Select(x => x.Id).FirstAsync());
        Is(HttpStatusCode.Conflict, await priya.PostAsJsonAsync("/api/quality/merge", new { keep = first, remove = stranger }));
        Is(HttpStatusCode.NoContent, await priya.PostAsJsonAsync("/api/quality/merge", new { keep = first, remove = second }));
        var person = await Get(priya, $"/api/candidates/{first}");
        Assert.Equal(vacancy, Assert.Single(person.GetProperty("history").EnumerateArray()).GetProperty("vacancyId").GetInt32());
        Assert.Equal(["DAX", "SQL"], person.GetProperty("skills").EnumerateArray().Select(x => x.GetProperty("name").GetString()!));
        Is(HttpStatusCode.NotFound, await priya.GetAsync($"/api/candidates/{second}"));
        foreach (var check in (await Get(priya, "/api/quality")).GetProperty("checks").EnumerateArray())
            Assert.Equal(Math.Min(50, check.GetProperty("problems").GetInt32()), (await Get(priya, $"/api/quality/{check.GetProperty("key").GetString()}")).GetArrayLength());
    }

    [Fact]
    public async Task Erasing_removes_the_person_and_keeps_the_numbers()
    {
        var (sara, vacancy, id, _) = await StartAsync("forget.me@example.com");
        await sara.PutAsJsonAsync($"/api/candidates/{id}", Person("forget.me@example.com", first: "Forgetta", last: "Please"));
        await sara.PostAsJsonAsync("/api/notes", new { on = "Candidate", id, kind = "Note", text = "Private" });
        var tomas = await app.SignInAsync("tomas");
        Is(HttpStatusCode.Forbidden, await sara.PostAsync($"/api/candidates/{id}/erase", null));
        Is(HttpStatusCode.Conflict, await tomas.PostAsync($"/api/candidates/{id}/erase", null)); // still in a process
        await sara.PostAsJsonAsync($"/api/vacancies/{vacancy}/close", new { reason = "Done" });
        Is(HttpStatusCode.NoContent, await tomas.PostAsync($"/api/candidates/{id}/erase", null));
        var left = await app.DbAsync(async db => (await db.Candidates.CountAsync(x => x.Email == "forget.me@example.com" || x.FirstName == "Forgetta"), await db.Notes.CountAsync(x => x.CandidateId == id),
            await db.AuditEntries.CountAsync(x => x.Text.Contains("Forgetta")), await db.Submissions.CountAsync(x => x.CandidateId == id)));
        Assert.Equal((0, 0, 0, 1), left);
    }

    [Fact]
    public async Task New_password_ends_the_other_sessions()
    {
        var (amara, tomas) = (await app.SignInAsync("amara"), await app.SignInAsync("tomas"));
        object New(string name, string password) => new { userName = name, firstName = "New", lastName = "Starter", jobTitle = "Consultant", role = "Consultant", monthlyTarget = 10_000, password };
        Is(HttpStatusCode.Forbidden, await tomas.PostAsJsonAsync("/api/team", New("starter", "long enough 1")));
        Is(HttpStatusCode.BadRequest, await amara.PostAsJsonAsync("/api/team", New("starter", "short")));
        var id = await NewId(await amara.PostAsJsonAsync("/api/team", New("starter", "long enough 1")));
        Is(HttpStatusCode.Conflict, await amara.PostAsJsonAsync("/api/team", New("Starter", "long enough 1")));

        async Task<(HttpStatusCode, HttpClient)> SignIn(string password)
        {
            var client = app.CreateClient();
            var r = await client.PostAsJsonAsync("/api/auth/login", new { userName = "starter", password });
            if (r.IsSuccessStatusCode) client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", (await r.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString());
            return (r.StatusCode, client);
        }
        var ((_, one), (_, two)) = (await SignIn("long enough 1"), await SignIn("long enough 1"));
        Is(HttpStatusCode.BadRequest, await one.PostAsJsonAsync("/api/auth/password", new { current = "wrong", next = "another long one" }));
        Is(HttpStatusCode.OK, await one.PostAsJsonAsync("/api/auth/password", new { current = "long enough 1", next = "another long one" }));
        Is(HttpStatusCode.Unauthorized, await two.GetAsync("/api/auth/me"));
        Assert.Equal(HttpStatusCode.Unauthorized, (await SignIn("long enough 1")).Item1);
        Assert.Equal(HttpStatusCode.OK, (await SignIn("another long one")).Item1);
        Is(HttpStatusCode.NoContent, await amara.PostAsJsonAsync($"/api/team/{id}/password", new { password = "reset by amara" }));
        Assert.Equal(HttpStatusCode.OK, (await SignIn("reset by amara")).Item1);
        Assert.Contains((await Get(amara, "/api/log?area=Account")).GetProperty("items").EnumerateArray(), x => x.GetProperty("text").GetString() == "Set a new password for starter");
    }
}
