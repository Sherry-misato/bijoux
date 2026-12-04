[CmdletBinding(SupportsShouldProcess)]
param([string]$TaskName = 'bijoux Science')

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
$envFile = Join-Path $root 'backend/.env.science'
$entryPoint = Join-Path $PSScriptRoot 'index.mjs'
$nodePath = (Get-Command node.exe -CommandType Application).Source

if ($PSCmdlet.ShouldProcess($TaskName, 'Register the PubMed due-check task for the current Windows account')) {
    if (!(Test-Path -LiteralPath $envFile -PathType Leaf)) {
        throw 'Create backend/.env.science before registering the task.'
    }
    $action = New-ScheduledTaskAction -Execute $nodePath -Argument ('--env-file="{0}" "{1}" tick' -f $envFile, $entryPoint) -WorkingDirectory $root
    $trigger = New-ScheduledTaskTrigger -Once -At ((Get-Date).AddMinutes(1)) -RepetitionInterval (New-TimeSpan -Minutes 15)
    $user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
    $principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew
    $task = New-ScheduledTask -Action $action -Trigger $trigger -Principal $principal -Settings $settings
    Register-ScheduledTask -TaskName $TaskName -InputObject $task
}
