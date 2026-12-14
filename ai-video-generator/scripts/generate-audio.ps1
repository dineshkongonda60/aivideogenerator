param(
    [Parameter(Mandatory=$true)]
    [string]$TextFile,

    [Parameter(Mandatory=$true)]
    [string]$OutputFile
)

Add-Type -AssemblyName System.Speech

$speech = New-Object System.Speech.Synthesis.SpeechSynthesizer

try {
    $text = Get-Content -LiteralPath $TextFile -Raw -Encoding UTF8

    $speech.Rate = 0
    $speech.Volume = 100

    $speech.SetOutputToWaveFile($OutputFile)

    $speech.Speak($text)

    Write-Host "Audio generated successfully: $OutputFile"
}
finally {
    $speech.Dispose()
}