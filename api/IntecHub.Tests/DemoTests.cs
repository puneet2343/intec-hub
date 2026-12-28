using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using IntecHub.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;

namespace IntecHub.Tests;

/// <summary>The API as an online demo: SQLite files instead of SQL Server, and one visitor for all tests of a class.</summary>
public class DemoFactory : ApiFactory
{
    private readonly string _visitor = Guid.NewGuid().ToString("N");

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.UseSetting("Demo:Enabled", "true");
    }

    protected override void ConfigureClient(HttpClient client)
    {
        base.ConfigureClient(client);
        client.DefaultRequestHeaders.Add(DemoStore.Header, _visitor + ".0");
    }

    public override async Task<T> DbAsync<T>(Func<AppDbContext, Task<T>> work)
    {
        Services.GetRequiredService<DemoStore>().Open(_visitor);
        await using var scope = Services.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<DemoVisitor>().Id = _visitor;
        return await work(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    /// <summary>A client that acts like the browser of a visitor: it remembers the revision.</summary>
    public Browser Visitor(string? id = null, long revision = 0) => new(CreateClient(), id ?? Guid.NewGuid().ToString("N"), revision);
}

public sealed class Browser(HttpClient client, string id, long revision)
{
    public string Id => id;
    public long Revision { get; set; } = revision;

    public async Task<HttpResponseMessage> SendAsync(HttpMethod method, string url, HttpContent? content = null)
    {
        client.DefaultRequestHeaders.Remove(DemoStore.Header);
        client.DefaultRequestHeaders.Add(DemoStore.Header, $"{id}.{Revision}");
        var response = await client.SendAsync(new HttpRequestMessage(method, url) { Content = content });
        if (response.IsSuccessStatusCode && response.Headers.TryGetValues(DemoStore.RevisionHeader, out var value)) Revision = long.Parse(value.Single());
        return response;
    }
    public async Task<JsonElement> GetAsync(string url) => await (await SendAsync(HttpMethod.Get, url)).EnsureSuccessStatusCode().Content.ReadFromJsonAsync<JsonElement>();

    public async Task<Browser> SignInAsync(string name)
    {
        var login = await SendAsync(HttpMethod.Post, "/api/auth/login", JsonContent.Create(new { userName = name, password = $"{name}@intec" }));
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", (await login.EnsureSuccessStatusCode().Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString());
        return this;
    }
    /// <summary>Signs in on a server that does not know this visitor: the copy stands in front of the request.</summary>
    public async Task SignInWithCopyAsync(string name, byte[] copy)
    {
        var login = new ByteArrayContent([.. copy, .. JsonSerializer.SerializeToUtf8Bytes(new { userName = name, password = $"{name}@intec" })]);
        login.Headers.ContentType = new MediaTypeHeaderValue("application/json");
        login.Headers.Add(DemoStore.CopyHeader, $"{copy.Length}");
        login.Headers.Add(DemoStore.MethodHeader, "POST");
        var response = (await SendAsync(HttpMethod.Post, "/api/auth/login", login)).EnsureSuccessStatusCode();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString());
    }
    public Task<HttpResponseMessage> AddTaskAsync(string title) => SendAsync(HttpMethod.Post, "/api/tasks", JsonContent.Create(new { title, dueOn = TimeProvider.System.Today() }));
    public async Task<bool> HasTaskAsync(string title) => (await GetAsync("/api/tasks?view=Today")).GetProperty("items").EnumerateArray().Any(x => x.GetProperty("title").GetString() == title);
    public async Task<byte[]> CopyAsync() => await (await SendAsync(HttpMethod.Get, "/api/demo/data")).EnsureSuccessStatusCode().Content.ReadAsByteArrayAsync();
    public Task<HttpResponseMessage> RestoreAsync(byte[] copy) => SendAsync(HttpMethod.Post, "/api/demo/data", new ByteArrayContent(copy));
}

/// <summary>Every test of the normal app also runs on the demo database.</summary>
public class DemoApiTests(DemoFactory app) : ApiTests(app), IClassFixture<DemoFactory>;
public class DemoWorkTests(DemoFactory app) : WorkTests(app), IClassFixture<DemoFactory>;

public class DemoTests(DemoFactory app) : IClassFixture<DemoFactory>
{
    private static async Task<string?> Code(HttpResponseMessage r) => (await r.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("code").GetString();

    [Fact]
    public async Task Visitors_do_not_see_each_other()
    {
        var (one, two) = (await app.Visitor().SignInAsync("sara"), await app.Visitor().SignInAsync("sara"));
        Assert.Equal(1, one.Revision); // signing in writes a line in the log
        Assert.Equal(HttpStatusCode.NoContent, (await one.AddTaskAsync("Only for one")).StatusCode);
        Assert.Equal(2, one.Revision);
        Assert.True(await one.HasTaskAsync("Only for one"));
        Assert.False(await two.HasTaskAsync("Only for one"));
        Assert.Equal(1, two.Revision);
        await one.AddTaskAsync(""); // refused, so nothing changed
        Assert.Equal(2, one.Revision);
    }

    [Fact]
    public async Task Copy_from_the_browser_works_on_a_new_server()
    {
        var before = await app.Visitor().SignInAsync("sara");
        await before.AddTaskAsync("Survives a restart");
        var copy = await before.CopyAsync();
        Assert.True(copy.Length < 2_000_000, $"{copy.Length} bytes");

        await using var restarted = new DemoFactory();
        var after = restarted.Visitor(before.Id, before.Revision);
        var refused = await after.SendAsync(HttpMethod.Get, "/api/dashboard");
        Assert.Equal(HttpStatusCode.Conflict, refused.StatusCode);
        Assert.Equal("restore", await Code(refused));
        Assert.Equal(HttpStatusCode.OK, (await after.RestoreAsync(copy)).StatusCode);
        Assert.Equal(before.Revision, after.Revision);
        await after.SignInAsync("sara");
        Assert.True(await after.HasTaskAsync("Survives a restart"));

        // Sending the old copy again does not undo what was done since.
        await after.AddTaskAsync("Newer than the copy");
        var now = after.Revision;
        Assert.Equal(HttpStatusCode.OK, (await after.RestoreAsync(copy)).StatusCode);
        Assert.Equal(now, after.Revision);
        Assert.True(await after.HasTaskAsync("Newer than the copy"));
    }

    [Fact]
    public async Task Old_copy_gets_a_new_number_when_the_browser_lost_a_change()
    {
        var before = await app.Visitor().SignInAsync("sara");
        var copy = await before.CopyAsync();
        await using var restarted = new DemoFactory();
        var after = restarted.Visitor(before.Id, before.Revision + 3);
        Assert.Equal(HttpStatusCode.OK, (await after.RestoreAsync(copy)).StatusCode);
        Assert.Equal(before.Revision + 4, after.Revision);
        // The first server is behind now and asks for the data, instead of showing something else.
        Assert.Equal(HttpStatusCode.Conflict, (await app.Visitor(before.Id, after.Revision).SendAsync(HttpMethod.Get, "/api/dashboard")).StatusCode);
    }

    [Fact]
    public async Task Change_brings_its_copy_and_another_server_can_go_on_with_it()
    {
        var first = await app.Visitor().SignInAsync("sara");
        async Task<(int Status, byte[] Body, byte[] Copy)> Change(Browser who, string title, byte[]? copy = null)
        {
            var json = JsonSerializer.SerializeToUtf8Bytes(new { title, dueOn = TimeProvider.System.Today() });
            var content = new ByteArrayContent([.. copy ?? [], .. json]);
            content.Headers.ContentType = new MediaTypeHeaderValue("application/json");
            content.Headers.Add(DemoStore.WantHeader, "1");
            if (copy is not null) { content.Headers.Add(DemoStore.CopyHeader, $"{copy.Length}"); content.Headers.Add(DemoStore.MethodHeader, "POST"); }
            var response = await who.SendAsync(HttpMethod.Post, "/api/tasks", content);
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var (parts, all) = (response.Headers.GetValues(DemoStore.AnswerHeader).Single().Split('.'), await response.Content.ReadAsByteArrayAsync());
            var length = int.Parse(parts[1]);
            return (int.Parse(parts[0]), all[..length], all[length..]);
        }
        var one = await Change(first, "First server");
        Assert.Equal(204, one.Status);
        Assert.Empty(one.Body);

        // The other server has never seen this visitor. The copy travels in front of the next change.
        await using var other = new DemoFactory();
        var second = other.Visitor(first.Id, first.Revision);
        await second.SignInWithCopyAsync("sara", one.Copy);
        var two = await Change(second, "Second server", one.Copy);
        Assert.Equal(204, two.Status);
        Assert.True(await second.HasTaskAsync("First server"));
        Assert.True(await second.HasTaskAsync("Second server"));

        // Back on the first server, which is behind now: a read with the copy in front.
        var back = app.Visitor(first.Id, second.Revision);
        await back.SignInWithCopyAsync("sara", two.Copy);
        Assert.True(await back.HasTaskAsync("Second server"));

        // A changed copy is refused, and the request behind it does not run.
        var bad = one.Copy.ToArray();
        bad[50] ^= 1;
        var refused = new ByteArrayContent(bad);
        refused.Headers.Add(DemoStore.CopyHeader, $"{bad.Length}");
        Assert.Equal(HttpStatusCode.BadRequest, (await back.SendAsync(HttpMethod.Post, "/api/dashboard", refused)).StatusCode);
        // A "no" of the API stays as it is and brings no copy.
        var empty = JsonContent.Create(new { title = "" });
        empty.Headers.Add(DemoStore.WantHeader, "1");
        var no = await back.SendAsync(HttpMethod.Post, "/api/tasks", empty);
        Assert.Equal(HttpStatusCode.BadRequest, no.StatusCode);
        Assert.False(no.Headers.Contains(DemoStore.AnswerHeader));
    }

    [Fact]
    public async Task Changed_or_foreign_copy_is_refused()
    {
        var owner = await app.Visitor().SignInAsync("sara");
        var copy = await owner.CopyAsync();
        async Task Refused(Browser who, byte[] data)
        {
            var response = await who.RestoreAsync(data);
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            Assert.Equal("unusable", await Code(response));
        }
        foreach (var place in new[] { 0, 32, 40, copy.Length - 1 }) // signature, revision, data
        {
            var changed = copy.ToArray();
            changed[place] ^= 1;
            await Refused(app.Visitor(owner.Id, 9), changed);
        }
        await Refused(app.Visitor(), copy);
        await Refused(app.Visitor(), Encoding.UTF8.GetBytes("SQLite format 3"));
        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, (await app.Visitor().RestoreAsync(new byte[4_400_000])).StatusCode);
    }

    [Fact]
    public async Task Request_needs_a_visitor()
    {
        var client = app.CreateClient();
        client.DefaultRequestHeaders.Remove(DemoStore.Header);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/dashboard")).StatusCode);
        foreach (var bad in new[] { "../../template.0", new string('a', 32), new string('A', 32) + ".0", new string('a', 32) + ".-1" })
        {
            client.DefaultRequestHeaders.Remove(DemoStore.Header);
            client.DefaultRequestHeaders.TryAddWithoutValidation(DemoStore.Header, bad);
            Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/dashboard")).StatusCode);
        }
    }

    [Fact]
    public async Task Demo_data_exists_only_in_the_demo()
    {
        await using var normal = new ApiFactory();
        var client = await normal.SignInAsync("amara");
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/demo/data")).StatusCode);
    }

    [Fact]
    public async Task Cv_must_be_small_in_the_demo()
    {
        var jonas = await app.Visitor().SignInAsync("jonas");
        var id = (await jonas.GetAsync("/api/candidates")).GetProperty("items")[0].GetProperty("id").GetInt32();
        MultipartFormDataContent File(int size)
        {
            var data = new byte[size];
            "%PDF-1.7"u8.CopyTo(data);
            return new MultipartFormDataContent { { new ByteArrayContent(data), "file", "cv.pdf" } };
        }
        Assert.Equal(HttpStatusCode.BadRequest, (await jonas.SendAsync(HttpMethod.Post, $"/api/candidates/{id}/cv", File(DemoStore.MaxCv + 1))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await jonas.SendAsync(HttpMethod.Post, $"/api/candidates/{id}/cv", File(DemoStore.MaxCv))).StatusCode);
    }
}
