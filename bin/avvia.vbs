' Avvia il ponte di stampa senza mostrare alcuna finestra.
'
' Lanciato da Windows all'avvio del PC e dall'icona "Quick Order - Stampa".
' Usa il Node incluso nella cartella del ponte: il cliente non deve avere
' Node installato a sistema.

Option Explicit

Dim shell, fso, baseDir, nodeExe, bridgeJs, cfgFile, logFile, cmd

Set shell = CreateObject("WScript.Shell")
Set fso   = CreateObject("Scripting.FileSystemObject")

baseDir  = fso.GetParentFolderName(WScript.ScriptFullName)
baseDir  = fso.GetParentFolderName(baseDir)          ' ...\QOPrintBridge
bridgeJs = fso.BuildPath(baseDir, "bin\qo-print-bridge.js")
nodeExe  = fso.BuildPath(baseDir, "node\node.exe")
cfgFile  = fso.BuildPath(shell.ExpandEnvironmentStrings("%USERPROFILE%"), ".qo-print-bridge.json")
logFile  = fso.BuildPath(baseDir, "bridge.log")

If Not fso.FileExists(bridgeJs) Then
    MsgBox "File del ponte mancanti." & vbCrLf & vbCrLf & _
           "Riesegui l'installazione (installa-windows.bat).", 16, "Quick Order - Stampanti"
    WScript.Quit 1
End If

If Not fso.FileExists(nodeExe) Then
    MsgBox "Manca un componente del ponte (Node)." & vbCrLf & vbCrLf & _
           "Riesegui l'installazione: lo scarica da solo.", 16, "Quick Order - Stampanti"
    WScript.Quit 1
End If

If Not fso.FileExists(cfgFile) Then
    MsgBox "Questo PC non e' ancora collegato al gestionale." & vbCrLf & vbCrLf & _
           "Riesegui l'installazione e inserisci il codice di accoppiamento.", _
           48, "Quick Order - Stampanti"
    WScript.Quit 1
End If

' Gia' attivo? Cerco un processo node che punti a questo script.
If ProcessoGiaAttivo("qo-print-bridge.js") Then
    MsgBox "Il ponte di stampa e' gia' attivo." & vbCrLf & vbCrLf & _
           "Se le comande non escono, usa l'icona" & vbCrLf & _
           """Quick Order - Verifica stampanti"".", 64, "Quick Order - Stampanti"
    WScript.Quit 0
End If

' 0 = finestra nascosta, False = non aspettare la fine.
cmd = """" & nodeExe & """ """ & bridgeJs & """ >> """ & logFile & """ 2>&1"
shell.Run "cmd /c " & cmd, 0, False

' -----------------------------------------------------------------------------
Function ProcessoGiaAttivo(tag)
    Dim wmi, list, p, out
    out = False
    On Error Resume Next
    Set wmi = GetObject("winmgmts:\\.\root\cimv2")
    Set list = wmi.ExecQuery("SELECT CommandLine FROM Win32_Process WHERE Name = 'node.exe'")
    For Each p In list
        If Not IsNull(p.CommandLine) Then
            If InStr(1, p.CommandLine, tag, vbTextCompare) > 0 Then
                out = True
                Exit For
            End If
        End If
    Next
    On Error GoTo 0
    ProcessoGiaAttivo = out
End Function
