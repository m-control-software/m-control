<#
    Adds a folder at the end of the user's PATH, unless it is there already.
    Returns $true when it added it. For install.ps1.

    [Environment]::SetEnvironmentVariable cannot do this without damage: it reads
    the PATH with every %VARIABLE% replaced by its value, and saves it as a type
    that Windows does not expand.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Folder,
    # Below HKEY_CURRENT_USER. A test names a key of its own.
    [string]$Key = 'Environment'
)

$ErrorActionPreference = 'Stop'

$environment = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey($Key)
try {
    $asStored = [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames
    $path = $environment.GetValue('Path', $null, $asStored)
    # What Windows itself uses for a new one.
    $type = [Microsoft.Win32.RegistryValueKind]::ExpandString
    if ($null -ne $path) { $type = $environment.GetValueKind('Path') }
    if ($null -ne $path -and $path -isnot [string]) {
        throw "The user's PATH in the registry (HKCU\$Key) is not a text but $type. Correct it, then run this again."
    }

    $wanted = $Folder.TrimEnd('\')
    foreach ($entry in "$path".Split(';')) {
        $full = [Environment]::ExpandEnvironmentVariables($entry.Trim().Trim('"')).TrimEnd('\')
        if ($full -eq $wanted) { return $false }
    }

    $separator = ';'
    if ("$path" -eq '' -or "$path".EndsWith(';')) { $separator = '' }
    $environment.SetValue('Path', "$path$separator$Folder", $type)
} finally {
    $environment.Dispose()
}

# The registry tells nobody. This does, so that a new terminal has the entry: it
# removes a variable that does not exist, and .NET then announces a change. Not $null:
# PowerShell passes that as an empty text, and newer versions of .NET would store it.
[Environment]::SetEnvironmentVariable('M_CONTROL_PATH_CHANGED', [NullString]::Value, 'User')
return $true
