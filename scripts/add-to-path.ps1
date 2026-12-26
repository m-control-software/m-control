<#
    Adds a folder at the end of the user's PATH, unless it is there already.
    Returns $true when it added it. For install.ps1.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Folder,
    # Below HKEY_CURRENT_USER. A test names a key of its own.
    [string]$Key = 'Environment'
)

$ErrorActionPreference = 'Stop'

$environment = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey($Key)
$path = $environment.GetValue('Path')
if ($path -like "*$Folder*") { return $false }
$environment.SetValue('Path', "$path;$Folder")
[Environment]::SetEnvironmentVariable('M_CONTROL_PATH_CHANGED', $null, 'User')
return $true
