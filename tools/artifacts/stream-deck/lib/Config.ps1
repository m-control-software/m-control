<#
    Type check of the config values.

    An error here names the key and the type it found, never the value: that can
    be a token in the wrong place.
#>

Set-StrictMode -Version Latest

function Get-DeckJsonTypeName {
    <# Names the type of a value from ConvertFrom-Json, for an error message. #>
    [CmdletBinding()] param($Value)
    if ($null -eq $Value)      { return 'null' }
    if ($Value -is [string])   { return 'a string' }
    if ($Value -is [bool])     { return 'a boolean' }
    if ($Value -is [array])    { return 'an array' }
    if ($Value -is [ValueType]) { return 'a number' }
    return 'an object'
}

function Assert-DeckConfigType {
    <#
        Throws unless $Key is a string or not set. With $AllowList an array of
        strings is right too. $null counts as not set.

        Reads the property itself: a function that returns an array hands over
        the entry of a one-entry array, so its type would be lost.
    #>
    [CmdletBinding()] param(
        $Config,
        [Parameter(Mandatory)][string]$Key,
        [switch]$AllowList
    )
    if ($null -eq $Config) { return }
    $prop = $Config.PSObject.Properties[$Key]
    if ($null -eq $prop -or $null -eq $prop.Value) { return }
    if ($prop.Value -is [string]) { return }

    $rule = "tools.$Key must be a string"
    if ($AllowList) { $rule += ' or an array of strings' }
    $found = "it is $(Get-DeckJsonTypeName $prop.Value)"

    if ($AllowList -and $prop.Value -is [array]) {
        $found = $null
        for ($i = 0; $i -lt $prop.Value.Count; $i++) {
            if ($prop.Value[$i] -isnot [string]) {
                $found = "entry $($i + 1) is $(Get-DeckJsonTypeName $prop.Value[$i])"
                break
            }
        }
        if (-not $found) { return }
    }
    throw "$rule, but $found. Fix it in ~/.m-control/config.json."
}
