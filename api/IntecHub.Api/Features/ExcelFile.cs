using ClosedXML.Excel;

namespace IntecHub.Api.Features;

/// <summary>Writes plain tables: bold headings, a frozen first row, filters, and real dates and numbers.</summary>
public static class ExcelFile
{
    public const string ContentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

    public static byte[] Write(params (string Name, string[] Headings, IEnumerable<object?[]> Rows)[] sheets)
    {
        using var book = new XLWorkbook();
        foreach (var (name, headings, rows) in sheets) Sheet(book, name, headings, rows);
        using var stream = new MemoryStream();
        book.SaveAs(stream);
        return stream.ToArray();
    }

    private static void Sheet(XLWorkbook book, string name, string[] headings, IEnumerable<object?[]> rows)
    {
        var sheet = book.AddWorksheet(name);
        for (var c = 0; c < headings.Length; c++) sheet.Cell(1, c + 1).Value = headings[c];
        var line = 2;
        foreach (var row in rows)
        {
            for (var c = 0; c < row.Length; c++)
            {
                var cell = sheet.Cell(line, c + 1);
                switch (row[c])
                {
                    case DateOnly d: cell.Value = d.ToDateTime(TimeOnly.MinValue); cell.Style.DateFormat.Format = "dd mmm yyyy"; break;
                    case decimal m: cell.Value = m; cell.Style.NumberFormat.Format = "#,##0.00"; break;
                    case int i: cell.Value = i; break;
                    case string s: cell.SetValue(s); break; // always text, never a formula
                }
            }
            line++;
        }
        sheet.Row(1).Style.Font.Bold = true;
        sheet.SheetView.FreezeRows(1);
        sheet.Range(1, 1, Math.Max(1, line - 1), headings.Length).SetAutoFilter();
        sheet.Columns().AdjustToContents(1, 200);
    }
}
