<#
    App resolution.

    Specs name an application ("vscode"); this file turns that into an absolute
    path on the current machine. That indirection is the whole portability fix:
    no spec ever stores C:\Users\<name>\... .

    Store apps need their own branch. Only an elevated process can list
    C:\Program Files\WindowsApps, and mctl normally runs without elevation. There
    a glob over Microsoft.ScreenSketch_*_x64__8wekyb3d8bbwe never matches, even
    though Test-Path on the full path of the same file returns true. Such apps
    declare an "appx" block and are located through Get-AppxPackage instead.

    Generalised from the original Repair-StreamDeckPaths.ps1.
#>

Set-StrictMode -Version Latest

function Expand-AppPath {
    <# Expands %VAR% style environment references. #>
    [CmdletBinding()] param([string]$Path)
    return [Environment]::ExpandEnvironmentVariables($Path)
}

function Select-DeckAppxPath {
    <#
        Chooses the path a key stores for an installed Store app.

        The package folder carries the version, so a key that stores
        $PackagePath breaks after the next Store update. The execution alias has
        the same path in every version, so it wins whenever it exists. An empty
        $AliasPath means that the spec names no alias.

        File.Exists, because it only asks for the attributes: an alias is a
        zero-byte reparse point that cannot be opened like a file.

        Returns @{ Path; AliasMissing }, or $null when neither file exists.
        AliasMissing is $true when the spec names an alias that is not there.
    #>
    [CmdletBinding()] param(
        [Parameter(Mandatory)][string]$PackagePath,
        [string]$AliasPath
    )
    if ($AliasPath -and [System.IO.File]::Exists($AliasPath)) {
        return @{ Path = $AliasPath; AliasMissing = $false }
    }
    if (-not (Test-Path -LiteralPath $PackagePath -PathType Leaf)) { return $null }
    return @{ Path = $PackagePath; AliasMissing = [bool]$AliasPath }
}

function Resolve-DeckAppx {
    <#
        Locates a Store app from its package family.

        The package is looked up even when the spec names an alias: only an
        installed package makes the AppUserModelId valid, and the Stream Deck
        app needs that id to launch the app.

        Returns @{ Path; BundleId; MissingAlias } or $null. MissingAlias is the
        alias that the spec names but this machine lacks.

        Get-AppxPackage is a Windows PowerShell cmdlet; under pwsh it can be
        absent or fail. A failed lookup does not abort the run: the ordinary
        candidate list is still tried. But it costs the key its bundle id, so
        the reason is added to $LookupFailures for the caller to report. A
        package that is not installed is no failure.
    #>
    [CmdletBinding()] param(
        [Parameter(Mandatory)]$Appx,
        [System.Collections.Generic.List[string]]$LookupFailures
    )

    $package = Get-SpecProperty $Appx 'package'
    $exe     = Get-SpecProperty $Appx 'exe'
    $aumid   = Get-SpecProperty $Appx 'aumid'
    $alias   = Get-SpecProperty $Appx 'alias'
    if ($alias -and $alias -match '[\\/:]') {
        throw ("App alias '$alias' must be a bare file name such as 'SnippingTool.exe'; " +
               'it is looked up in %LOCALAPPDATA%\Microsoft\WindowsApps.')
    }
    if (-not $package -or -not $exe) { return $null }

    try {
        $pkg = @(Get-AppxPackage -Name $package -ErrorAction Stop) |
               Sort-Object -Property Version -Descending | Select-Object -First 1
    } catch {
        $reason = $_.Exception.Message
        # Its own message talks about a misspelled name.
        if ($_.Exception -is [System.Management.Automation.CommandNotFoundException]) {
            $reason = 'this PowerShell has no usable Get-AppxPackage'
        }
        if ($null -ne $LookupFailures) { $LookupFailures.Add($reason) }
        return $null
    }
    if (-not $pkg -or -not $pkg.InstallLocation) { return $null }

    $aliasPath = ''
    if ($alias) {
        $aliasPath = Join-Path (Expand-AppPath '%LOCALAPPDATA%\Microsoft\WindowsApps') $alias
    }
    $choice = Select-DeckAppxPath -PackagePath (Join-Path $pkg.InstallLocation $exe) -AliasPath $aliasPath
    if (-not $choice) { return $null }

    return @{
        Path         = $choice.Path
        BundleId     = $aumid
        MissingAlias = $(if ($choice.AliasMissing) { $alias } else { $null })
    }
}

function Resolve-DeckApp {
    <#
        Resolves one app definition.

        Definition fields:
          appx       : { package, exe, aumid, alias } for Store apps; tried
                       first. alias is optional: see Resolve-DeckAppx
          candidates : ordered list of absolute paths; may contain wildcards
          command    : bare command name to look up on PATH as a last resort

        Wildcard candidates resolve to the highest-sorting match, which picks
        the newest version for paths carrying a version number.

        Returns @{ Path; BundleId } - BundleId is $null for ordinary apps - or
        $null when nothing matches. Callers decide whether that is fatal. A
        Store app also carries MissingAlias. $LookupFailures: see
        Resolve-DeckAppx.
    #>
    [CmdletBinding()] param(
        [Parameter(Mandatory)]$Definition,
        [System.Collections.Generic.List[string]]$LookupFailures
    )

    $appx = Get-SpecProperty $Definition 'appx'
    if ($appx) {
        $hit = Resolve-DeckAppx -Appx $appx -LookupFailures $LookupFailures
        if ($hit) { return $hit }
    }

    foreach ($candidate in @(Get-SpecProperty $Definition 'candidates' @())) {
        $expanded = Expand-AppPath $candidate

        if ($expanded -match '[*?]') {
            # Not $matches: the -match above populates that automatic variable.
            $hits = @(Resolve-Path -Path $expanded -ErrorAction SilentlyContinue |
                      Sort-Object -Property Path -Descending)
            if ($hits.Count -gt 0) { return @{ Path = $hits[0].Path; BundleId = $null } }
            continue
        }

        if (Test-Path -LiteralPath $expanded -PathType Leaf) {
            return @{ Path = $expanded; BundleId = $null }
        }
    }

    $command = Get-SpecProperty $Definition 'command'
    if ($command) {
        $cmd = Get-Command $command -CommandType Application -ErrorAction SilentlyContinue |
               Select-Object -First 1
        if ($cmd) { return @{ Path = $cmd.Source; BundleId = $null } }
    }

    return $null
}

function Resolve-DeckApps {
    <#
        Resolves every app declared across all packs.
        Returns @{ Resolved = @{id->path}; BundleIds = @{id->aumid};
        Missing = @(id); Warnings = @(message) }. The caller logs the warnings:
        stdout belongs to the protocol, so this file never writes to it.
    #>
    [CmdletBinding()] param([Parameter(Mandatory)]$Model)

    $resolved  = @{}
    $bundleIds = @{}
    $missing   = [System.Collections.Generic.List[string]]::new()
    $warnings  = [System.Collections.Generic.List[string]]::new()
    # reason -> app ids. One cause usually hits every Store app, and is one warning.
    $lookupFailures = [ordered]@{}

    foreach ($id in $Model.Apps.Keys) {
        $reasons = [System.Collections.Generic.List[string]]::new()
        $hit = Resolve-DeckApp -Definition $Model.Apps[$id].Def -LookupFailures $reasons
        foreach ($reason in $reasons) {
            if (-not $lookupFailures.Contains($reason)) { $lookupFailures[$reason] = @() }
            $lookupFailures[$reason] += "'$id'"
        }
        if ($hit) {
            $resolved[$id] = $hit.Path
            if ($hit.BundleId) { $bundleIds[$id] = $hit.BundleId }
            $missingAlias = Get-SpecProperty $hit 'MissingAlias'
            if ($missingAlias) {
                $warnings.Add("App '$id': the execution alias '$missingAlias' is not available, so its key " +
                    'stores a path with a version number and can break after a Store update. ' +
                    'Switch the alias on in the Windows settings (App execution aliases) and run this again.')
            }
        } else {
            $missing.Add($id)
        }
    }

    foreach ($reason in $lookupFailures.Keys) {
        $warnings.Add("App $($lookupFailures[$reason] -join ', '): the Store package could not be looked up " +
            "($reason). Without it a key has no bundle id, which the Stream Deck app needs to launch a Store app. " +
            'Run this with Windows PowerShell 5.1, and check that Get-AppxPackage works there.')
    }

    return @{
        Resolved = $resolved; BundleIds = $bundleIds
        Missing  = @($missing); Warnings = @($warnings)
    }
}
