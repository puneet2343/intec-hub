using System.Globalization;
using System.Text.RegularExpressions;
using ClosedXML.Excel;
using CsvHelper;
using CsvHelper.Configuration;

namespace IntecHub.Api.Domain;

/// <summary>A problem with the whole file. The message is shown to the user.</summary>
public class ImportFileException(string message) : Exception(message);

public record RawCandidate(int Row, string FirstName, string LastName, string Email, string JobTitle, string Area, string Location);
public record RowMessage(int Row, string Name, string Email, string Reason);
public record ExistingPerson(string FirstName, string LastName, string JobTitle);
public record ImportResult(List<RawCandidate> Valid, List<RowMessage> Rejected, List<RowMessage> Warnings);

public static partial class CandidateImport
{
    /// <summary>4 MB, because the host of the web app refuses requests above 4.5 MB.</summary>
    public const long MaxBytes = 4 * 1024 * 1024;
    public const int MaxRows = 5_000;
    public static readonly string[] Columns = ["FirstName", "LastName", "Email", "JobTitle", "Area", "Location"];

    /// <summary>The row rules. No database and no files here, so they are easy to test.</summary>
    public static ImportResult Check(IEnumerable<RawCandidate> rows, IReadOnlySet<string> existingEmails, IEnumerable<ExistingPerson> existingPeople)
    {
        var result = new ImportResult([], [], []);
        var firstRowOfEmail = new Dictionary<string, int>();
        var people = existingPeople.Select(x => PersonKey(x.FirstName, x.LastName, x.JobTitle)).ToHashSet();

        foreach (var raw in rows)
        {
            var row = raw with
            {
                FirstName = Clean(raw.FirstName), LastName = Clean(raw.LastName), Email = raw.Email.Trim().ToLowerInvariant(),
                JobTitle = Clean(raw.JobTitle), Location = Clean(raw.Location),
                Area = Areas.All.FirstOrDefault(a => a.Equals(Clean(raw.Area), StringComparison.OrdinalIgnoreCase)) ?? "",
            };
            var problems = new List<string>();
            Need(row.FirstName, "First name", 40, problems);
            Need(row.LastName, "Last name", 40, problems);
            Need(row.JobTitle, "Job title", 80, problems);
            Need(row.Location, "Location", 60, problems);

            if (row.Area == "") problems.Add(string.IsNullOrWhiteSpace(raw.Area) ? "Area is missing" : $"Area \"{Short(Clean(raw.Area))}\" is not one of ours");
            if (row.Email == "") problems.Add("Email is missing");
            else if (!IsEmail(row.Email)) problems.Add("Email does not look right");
            else if (existingEmails.Contains(row.Email)) problems.Add("Duplicate: this email is already in the system");
            else if (firstRowOfEmail.TryGetValue(row.Email, out var first)) problems.Add($"Duplicate: same email as row {first}");

            var name = $"{row.FirstName} {row.LastName}".Trim();
            if (problems.Count > 0)
            {
                result.Rejected.Add(new(row.Row, Short(name), Short(row.Email), string.Join(". ", problems) + "."));
                continue;
            }
            firstRowOfEmail.Add(row.Email, row.Row);
            result.Valid.Add(row);
            if (!people.Add(PersonKey(row.FirstName, row.LastName, row.JobTitle)))
                result.Warnings.Add(new(row.Row, name, row.Email, "Same name and job title as another candidate. Please check it is not the same person."));
        }
        return result;
    }

    public static List<RawCandidate> Read(Stream stream, string fileName)
    {
        try
        {
            var rows = Path.GetExtension(fileName).ToLowerInvariant() switch
            {
                ".csv" => ReadCsv(stream),
                ".xlsx" => ReadExcel(stream),
                _ => throw new ImportFileException("Please choose a .csv or .xlsx file."),
            };
            return rows.Count > 0 ? rows : throw new ImportFileException("The file has no rows under the headings.");
        }
        catch (Exception ex) when (ex is not ImportFileException)
        {
            throw new ImportFileException("This file could not be read. Save it again as .csv or .xlsx and try once more.");
        }
    }

    private static List<RawCandidate> ReadCsv(Stream stream)
    {
        using var reader = new StreamReader(stream);
        using var csv = new CsvReader(reader, new CsvConfiguration(CultureInfo.InvariantCulture) { PrepareHeaderForMatch = a => Key(a.Header), MissingFieldFound = null });
        if (!csv.Read() || !csv.ReadHeader()) throw new ImportFileException("The file is empty.");
        CheckHeadings(csv.HeaderRecord!);
        var rows = new List<RawCandidate>();
        while (csv.Read()) Add(rows, csv.Parser.RawRow, [.. Columns.Select(c => csv.GetField(c) ?? "")]);
        return rows;
    }

    private static List<RawCandidate> ReadExcel(Stream stream)
    {
        using var book = new XLWorkbook(stream);
        var range = book.Worksheets.First().RangeUsed() ?? throw new ImportFileException("The file is empty.");
        var header = range.FirstRow().Cells().Select(c => c.GetString()).ToArray();
        CheckHeadings(header);
        var index = Columns.Select(c => Array.FindIndex(header, h => Key(h) == Key(c)) + 1).ToArray();
        var rows = new List<RawCandidate>();
        foreach (var row in range.Rows().Skip(1)) Add(rows, row.RowNumber(), [.. index.Select(i => row.Cell(i).Value.ToString(CultureInfo.InvariantCulture))]);
        return rows;
    }

    private static void Add(List<RawCandidate> rows, int number, string[] v)
    {
        if (v.All(string.IsNullOrWhiteSpace)) return;
        if (rows.Count >= MaxRows) throw new ImportFileException($"The file has more than {MaxRows} rows. Please split it.");
        rows.Add(new(number, v[0], v[1], v[2], v[3], v[4], v[5]));
    }

    private static void CheckHeadings(string[] header)
    {
        var found = header.Select(Key).ToHashSet();
        var missing = Columns.Where(c => !found.Contains(Key(c))).ToArray();
        if (missing.Length > 0) throw new ImportFileException($"Missing column: {string.Join(", ", missing)}. Download the template to see the right headings.");
    }

    private static void Need(string value, string label, int max, List<string> problems)
    {
        if (value == "") problems.Add($"{label} is missing");
        else if (value.Length > max) problems.Add($"{label} is longer than {max} characters");
        // A cell that starts like this becomes a formula when somebody opens an export in Excel.
        else if (value[0] is '=' or '+' or '-' or '@') problems.Add($"{label} cannot start with {value[0]}");
    }

    public static bool IsEmail(string value) => value.Length <= 160 && EmailPattern().IsMatch(value);

    private static string Clean(string value) => Spaces().Replace(value, " ").Trim();
    private static string Short(string value) => value.Length > 40 ? value[..40] + "..." : value;
    private static string PersonKey(string first, string last, string title) => $"{first}|{last}|{title}".ToLowerInvariant();
    private static string Key(string? heading) => new([.. (heading ?? "").Where(char.IsLetterOrDigit).Select(char.ToLowerInvariant)]);

    [GeneratedRegex(@"\s+")] private static partial Regex Spaces();
    [GeneratedRegex(@"^[^\s@<>""',;=+]+(\+[^\s@<>""',;=+]+)?@[^\s@<>""',;=+]+\.[^\s@<>""',;=+.]{2,}$")] private static partial Regex EmailPattern();
}
