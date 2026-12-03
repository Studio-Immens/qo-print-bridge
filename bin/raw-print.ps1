<#
.SYNOPSIS
    Invia dati RAW a una stampante Windows (spooler Win32).

.DESCRIPTION
    Le stampanti termiche ESC/POS su Windows non accettano il testo
    "formattato" del driver: vogliono i byte grezzi. Questo script apre la
    stampante dallo spooler e scrive il file cosi' com'e'.

.PARAMETER PrinterName
    Nome esatto della stampante come appare in "Dispositivi e stampanti".

.PARAMETER FilePath
    Percorso del file .bin contenente il flusso ESC/POS.

.PARAMETER DataType
    Tipo di documento: RAW (default) oppure TEXT.

.EXAMPLE
    .\raw-print.ps1 -PrinterName "EPSON TM-T20III" -FilePath C:\temp\ticket.bin
#>
param(
    [Parameter(Mandatory = $true)][string]$PrinterName,
    [Parameter(Mandatory = $true)][string]$FilePath,
    [string]$DataType = 'RAW'
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path -LiteralPath $FilePath)) {
    Write-Error "File non trovato: $FilePath"
    exit 2
}

Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Runtime.InteropServices;

public class RawPrinterHelper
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

    [DllImport("winspool.Drv", EntryPoint = "StartPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "EndPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "WritePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, int dwCount, out int dwWritten);

    public static bool SendBytes(string printerName, byte[] bytes, string dataType)
    {
        IntPtr hPrinter = IntPtr.Zero;
        if (!OpenPrinter(printerName, out hPrinter, IntPtr.Zero))
        {
            return false;
        }

        bool ok = false;
        try
        {
            DOCINFOA di = new DOCINFOA();
            di.pDocName = "Quick Order Ticket";
            di.pDataType = dataType;

            if (!StartDocPrinter(hPrinter, 1, di))
            {
                return false;
            }

            try
            {
                if (!StartPagePrinter(hPrinter)) { return false; }
                try
                {
                    IntPtr pUnmanagedBytes = Marshal.AllocHGlobal(bytes.Length);
                    try
                    {
                        Marshal.Copy(bytes, 0, pUnmanagedBytes, bytes.Length);
                        int written;
                        ok = WritePrinter(hPrinter, pUnmanagedBytes, bytes.Length, out written);
                    }
                    finally
                    {
                        Marshal.FreeHGlobal(pUnmanagedBytes);
                    }
                }
                finally
                {
                    EndPagePrinter(hPrinter);
                }
            }
            finally
            {
                EndDocPrinter(hPrinter);
            }
        }
        finally
        {
            ClosePrinter(hPrinter);
        }

        return ok;
    }
}
'@

$bytes = [System.IO.File]::ReadAllBytes($FilePath)

try {
    $ok = [RawPrinterHelper]::SendBytes($PrinterName, $bytes, $DataType)
} catch {
    Write-Error "Errore stampante: $($_.Exception.Message)"
    exit 3
}

if (-not $ok) {
    # Errori Win32 piu' comuni, tradotti in qualcosa di utile.
    $code = [System.Runtime.InteropServices.Marshal]::GetLastWin32Error()
    $hint = switch ($code) {
        5       { "Accesso negato: avviate il terminale come amministratore." }
        1801    { "Nome stampante inesistente: controllate che sia scritto esattamente come in 'Dispositivi e stampanti'." }
        1804    { "Questa stampante non accetta dati RAW. E' una stampante ESC/POS? Le stampanti 'Microsoft Print to PDF' o Office non funzionano: serve una termica vera, oppure una coda configurata in RAW." }
        1722    { "Lo spooler di Windows non risponde. Riavviate il servizio 'Print Spooler'." }
        default { "Codice errore Win32 $code." }
    }
    Write-Error "Stampa non riuscita su '$PrinterName'. $hint"
    exit 4
}

Write-Output "OK $($bytes.Length) byte inviati a $PrinterName"
exit 0
