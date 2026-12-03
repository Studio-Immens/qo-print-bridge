<#
.SYNOPSIS
    Diagnostica: verifica che il ponte possa parlare con una stampante Windows.
#>
param([string]$PrinterName = '')

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

public class RawDiag
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public class DOCINFOA
    {
        [MarshalAs(UnmanagedType.LPWStr)] public string pDocName;
        [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile;
        [MarshalAs(UnmanagedType.LPWStr)] public string pDataType;
    }

    [DllImport("winspool.Drv", EntryPoint = "OpenPrinterA", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool OpenPrinter(string szPrinter, out IntPtr hPrinter, IntPtr pd);

    [DllImport("winspool.Drv", EntryPoint = "ClosePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool ClosePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "StartDocPrinterA", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartDocPrinter(IntPtr hPrinter, int level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOA di);

    [DllImport("winspool.Drv", EntryPoint = "EndDocPrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndDocPrinter(IntPtr hPrinter);

    public static string Check(string printerName)
    {
        IntPtr h = IntPtr.Zero;
        if (!OpenPrinter(printerName, out h, IntPtr.Zero))
        {
            return "OpenPrinter FALLITO, errore Win32 " + Marshal.GetLastWin32Error();
        }

        DOCINFOA di = new DOCINFOA();
        di.pDocName = "Quick Order Diag";
        di.pDataType = "RAW";

        bool started = StartDocPrinter(h, 1, di);
        string result = started ? "StartDocPrinter OK" : ("StartDocPrinter FALLITO, errore Win32 " + Marshal.GetLastWin32Error());
        if (started) { EndDocPrinter(h); }
        ClosePrinter(h);
        return result;
    }
}
'@

if ([string]::IsNullOrWhiteSpace($PrinterName)) {
    Write-Host "Stampanti installate:`n"
    Get-Printer | Select-Object Name, DriverName, PortName | Format-Table -AutoSize
    exit 0
}

Write-Host "Verifico: $PrinterName"
Write-Host ([RawDiag]::Check($PrinterName))
