using System.Collections.Concurrent;
using System.Globalization;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using IntecHub.Api.Features;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace IntecHub.Api.Data;

/// <summary>Whose data this request reads and writes. Without a visitor it is the template that everybody starts with.</summary>
public class DemoVisitor(DemoStore store)
{
    public string Id { get; set; } = "";
    public string File => Id == "" ? store.Template : store.FileOf(Id);
}

/// <summary>
/// The online demo. Every visitor gets an own copy of the made-up data. The server may forget it at any time: the browser keeps a signed copy
/// and sends it back when the server answers "restore". The revision counts the changes, so an old copy is never used by mistake.
/// Several servers can run at once. So the web part gets the new copy together with the answer to every change, and can put it in front of a
/// request to a server that does not know the visitor yet.
/// </summary>
public sealed partial class DemoStore(IConfiguration config, ILogger<DemoStore> log) : IDisposable
{
    public const string Header = "X-Demo", RevisionHeader = "X-Demo-Rev";
    /// <summary>In: "send me the copy after this change". Out: "status.length" of the real answer, which stands in front of the copy.</summary>
    public const string WantHeader = "X-Demo-Want", AnswerHeader = "X-Demo-Answer";
    /// <summary>In: the length of a copy that stands in front of the body, and the method that the request really has.</summary>
    public const string CopyHeader = "X-Demo-Copy", MethodHeader = "X-Demo-Method";
    public const int MaxCv = 1024 * 1024, MaxAllCvs = 5 * 512 * 1024;
    private const int MaxVisitors = 150, MaxPacked = 4_300_000, MaxUnpacked = 40 * 1024 * 1024, Head = 32 + 8;
    private static readonly TimeSpan Idle = TimeSpan.FromHours(1);

    private sealed class Entry
    {
        public readonly SemaphoreSlim Turn = new(1);
        public long Revision;
        public bool Ready;
        public DateTime UsedAtUtc = DateTime.UtcNow;
    }

    private readonly string _folder = Directory.CreateTempSubdirectory("intec-hub-demo-").FullName;
    private readonly ConcurrentDictionary<string, Entry> _visitors = new();
    private byte[] _key = [];

    public string Template => Path.Combine(_folder, "template.db");
    public string FileOf(string id) => Path.Combine(_folder, $"{id}.db");

    [GeneratedRegex(@"^([0-9a-f]{32})\.(\d{1,9})\z")] private static partial Regex HeaderPattern();

    /// <summary>Makes the template. The key depends on the tables, so a copy from before a change of the tables is refused.</summary>
    public async Task PrepareAsync(AppDbContext db, DateOnly today)
    {
        await DemoDatabase.CreateAsync(db);
        await SeedData.EnsureSeededAsync(db, today);
        _key = HMACSHA256.HashData(Auth.Key(config).Key, Encoding.UTF8.GetBytes("demo data " + db.Database.GenerateCreateScript()));
    }

    /// <summary>Runs one request on the data of its visitor. Requests of one visitor wait for each other, those of different visitors do not.</summary>
    public async Task RunAsync(HttpContext http, RequestDelegate next)
    {
        if (!http.Request.Path.StartsWithSegments("/api")) { await next(http); return; }
        if (HeaderPattern().Match(http.Request.Headers[Header].ToString()) is not { Success: true } match) { await Say(http, 400, "This is a demo and the request has no visitor."); return; }
        var (id, wanted) = (match.Groups[1].Value, long.Parse(match.Groups[2].Value, CultureInfo.InvariantCulture));
        CleanUp(id);

        var x = _visitors.GetOrAdd(id, _ => new Entry());
        await x.Turn.WaitAsync(http.RequestAborted);
        try
        {
            x.UsedAtUtc = DateTime.UtcNow;
            http.RequestServices.GetRequiredService<DemoVisitor>().Id = id;
            var data = http.Request.Path.Equals("/api/demo/data", StringComparison.OrdinalIgnoreCase);
            if (data && HttpMethods.IsPost(http.Request.Method))
            {
                if (await ReadAsync(http) is { } sent && await RestoreAsync(http, x, id, wanted, sent)) await http.Response.WriteAsJsonAsync(new { revision = x.Revision });
                return;
            }
            if (http.Request.Headers.TryGetValue(CopyHeader, out var size))
            {
                if (!int.TryParse(size, NumberStyles.None, CultureInfo.InvariantCulture, out var length) || length > MaxPacked || length > http.Request.ContentLength) { await Say(http, 400, "This copy cannot be used.", "unusable"); return; }
                var copy = new byte[length];
                await http.Request.Body.ReadExactlyAsync(copy, http.RequestAborted);
                if (!await RestoreAsync(http, x, id, wanted, copy)) return;
                http.Request.ContentLength -= length;
                http.Request.Method = http.Request.Headers[MethodHeader].ToString() is { Length: > 0 } method ? method : HttpMethods.Get;
            }
            if (!x.Ready && wanted == 0) Fill(x, 0, () => File.Copy(Template, FileOf(id), true));
            if (!x.Ready || x.Revision < wanted) { await Say(http, 409, "The server needs your demo data again.", "restore"); return; }
            if (data && HttpMethods.IsGet(http.Request.Method)) { await SendAsync(http, x, id); return; }

            var changes = !HttpMethods.IsGet(http.Request.Method) && !HttpMethods.IsHead(http.Request.Method);
            if (changes && http.Request.Headers.ContainsKey(WantHeader)) { await AnswerWithCopyAsync(http, next, x, id); return; }
            http.Response.OnStarting(() =>
            {
                if (changes && http.Response.StatusCode < 400) http.Response.Headers[RevisionHeader] = (++x.Revision).ToString(CultureInfo.InvariantCulture);
                return Task.CompletedTask;
            });
            await next(http);
            if (!http.Response.HasStarted) await http.Response.StartAsync(); // so the new revision counts before the next request
        }
        finally { x.Turn.Release(); }
    }

    /// <summary>Runs a change and sends the real answer and the new copy together, so no change can get lost between two servers.</summary>
    private async Task AnswerWithCopyAsync(HttpContext http, RequestDelegate next, Entry x, string id)
    {
        var real = http.Response.Body;
        using var answer = new MemoryStream();
        http.Response.Body = answer;
        try { await next(http); }
        finally { http.Response.Body = real; }

        byte[] copy = [];
        if (http.Response.StatusCode < 400)
        {
            http.Response.Headers[RevisionHeader] = (++x.Revision).ToString(CultureInfo.InvariantCulture);
            copy = await PackAsync(x, id) ?? [];
            http.Response.Headers[AnswerHeader] = $"{http.Response.StatusCode}.{answer.Length}";
            http.Response.StatusCode = 200; // "204 No Content" could not carry the copy
        }
        http.Response.ContentLength = answer.Length + copy.Length;
        answer.Position = 0;
        await answer.CopyToAsync(real, http.RequestAborted);
        await real.WriteAsync(copy, http.RequestAborted);
    }

    /// <summary>signature (32 bytes), revision (8 bytes), packed database. Nothing when it is too large to keep.</summary>
    private async Task<byte[]?> PackAsync(Entry x, string id)
    {
        var copy = Path.Combine(_folder, $"{Guid.NewGuid():N}.tmp");
        try
        {
            await using (var db = new SqliteConnection(DemoDatabase.ConnectionString(FileOf(id))))
            {
                await db.OpenAsync();
                await using var command = db.CreateCommand();
                command.CommandText = "VACUUM INTO $file";
                command.Parameters.AddWithValue("$file", copy);
                await command.ExecuteNonQueryAsync();
            }
            using var blob = new MemoryStream();
            blob.Write(new byte[32]);
            blob.Write(BitConverter.GetBytes(x.Revision));
            await using (var zip = new GZipStream(blob, CompressionLevel.Fastest, true))
            await using (var file = File.OpenRead(copy)) await file.CopyToAsync(zip);
            if (blob.Length > MaxPacked) return null;
            var bytes = blob.ToArray();
            Sign(id, bytes.AsSpan(32)).CopyTo(bytes, 0);
            return bytes;
        }
        finally { File.Delete(copy); }
    }

    private async Task SendAsync(HttpContext http, Entry x, string id)
    {
        if (await PackAsync(x, id) is not { } bytes) { await Say(http, 413, "The demo data is too large to keep in the browser."); return; }
        http.Response.ContentType = "application/octet-stream";
        http.Response.ContentLength = bytes.Length;
        http.Response.Headers[RevisionHeader] = x.Revision.ToString(CultureInfo.InvariantCulture);
        await http.Response.Body.WriteAsync(bytes);
    }

    private static async Task<byte[]?> ReadAsync(HttpContext http)
    {
        using var body = new MemoryStream();
        var buffer = new byte[81920];
        for (int n; (n = await http.Request.Body.ReadAsync(buffer, http.RequestAborted)) > 0;)
        {
            if (body.Length + n > MaxPacked) { await Say(http, 413, "This copy is too large."); return null; }
            body.Write(buffer, 0, n);
        }
        return body.ToArray();
    }

    /// <summary>Puts the copy in place, unless this server has something newer. False means that the visitor already got a "no".</summary>
    private async Task<bool> RestoreAsync(HttpContext http, Entry x, string id, long wanted, byte[] blob)
    {
        // Nothing is unpacked or opened before the signature is right: only a copy that this app made itself gets in.
        if (blob.Length <= Head || !CryptographicOperations.FixedTimeEquals(Sign(id, blob.AsSpan(32)), blob.AsSpan(0, 32))) { await Say(http, 400, "This copy cannot be used.", "unusable"); return false; }
        var revision = BitConverter.ToInt64(blob, 32);
        if (!x.Ready || x.Revision < revision)
        {
            var temp = Path.Combine(_folder, $"{Guid.NewGuid():N}.tmp");
            try
            {
                if (!await UnpackAsync(blob, temp)) { await Say(http, 400, "This copy cannot be used.", "unusable"); return false; }
                Fill(x, revision, () => File.Move(temp, FileOf(id), true));
            }
            finally { File.Delete(temp); }
        }
        // The browser had not kept its last change yet. A new number makes sure that no other server mistakes its own data for this.
        if (x.Revision < wanted) x.Revision = wanted + 1;
        http.Response.Headers[RevisionHeader] = x.Revision.ToString(CultureInfo.InvariantCulture);
        return true;
    }

    private static async Task<bool> UnpackAsync(byte[] blob, string file)
    {
        await using var zip = new GZipStream(new MemoryStream(blob, Head, blob.Length - Head), CompressionMode.Decompress);
        await using var target = File.Create(file);
        var buffer = new byte[81920];
        for (int n; (n = await zip.ReadAsync(buffer)) > 0;)
        {
            if (target.Length + n > MaxUnpacked) return false;
            await target.WriteAsync(buffer.AsMemory(0, n));
        }
        return true;
    }

    private static void Fill(Entry x, long revision, Action write)
    {
        write();
        (x.Revision, x.Ready) = (revision, true);
    }

    private byte[] Sign(string id, ReadOnlySpan<byte> data)
    {
        using var hash = IncrementalHash.CreateHMAC(HashAlgorithmName.SHA256, _key);
        hash.AppendData(Encoding.ASCII.GetBytes(id));
        hash.AppendData(data);
        return hash.GetHashAndReset();
    }

    /// <summary>Forgets who was away for an hour, and the longest quiet ones when there are too many. Their browsers still have everything.</summary>
    private void CleanUp(string current)
    {
        var old = DateTime.UtcNow - Idle;
        var all = _visitors.ToArray();
        var over = all.Length - MaxVisitors;
        if (over <= 0 && all.All(x => x.Value.UsedAtUtc >= old)) return;
        foreach (var (id, x) in all.OrderBy(x => x.Value.UsedAtUtc).Where((x, i) => x.Key != current && (i < over || x.Value.UsedAtUtc < old)))
        {
            if (!x.Turn.Wait(0)) continue; // busy, so not idle
            try { x.Ready = false; _visitors.TryRemove(id, out _); File.Delete(FileOf(id)); }
            catch (IOException error) { log.LogWarning(error, "A demo file could not be deleted"); }
            finally { x.Turn.Release(); }
        }
    }

    private static Task Say(HttpContext http, int status, string message, string? code = null)
    {
        http.Response.StatusCode = status;
        return http.Response.WriteAsJsonAsync(new { message, code });
    }

    /// <summary>For tests: the data of a visitor, made when it is not there yet.</summary>
    public void Open(string id)
    {
        var x = _visitors.GetOrAdd(id, _ => new Entry());
        if (!x.Ready) Fill(x, 0, () => File.Copy(Template, FileOf(id), true));
    }

    public void Dispose()
    {
        try { Directory.Delete(_folder, true); } catch (IOException) { /* the system empties its temp folder itself */ }
    }
}
