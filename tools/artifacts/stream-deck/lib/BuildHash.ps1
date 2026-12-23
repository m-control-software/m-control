<#
    Content hashes of a staged build, so that two builds can be compared.

    Counts cannot show a changed title, icon or path. One hash for the whole
    build says that something changed; one per page says where.

    They compare builds on the SAME machine only: a build holds absolute paths,
    the device serial and icons rendered with the local fonts. And they compare
    builds with builds, never with the installed profile, which the Stream Deck
    app rewrites by itself.
#>

Set-StrictMode -Version Latest

function ConvertTo-CanonicalJson {
    <#
        One text per value: keys sorted by ordinal at every level, arrays in
        their own order, no whitespace.

        The generated JSON itself cannot be hashed. Some action blocks pass
        through a plain [hashtable], whose order is not guaranteed and differs
        between processes in PowerShell 7.

        For hashing, not for writing files: control characters stay unescaped.
        Takes dictionaries as well as ConvertFrom-Json output, and throws on a
        type it does not know rather than hash something ambiguous.
    #>
    [CmdletBinding()] param($Value)

    if ($null -eq $Value) { return 'null' }
    if ($Value -is [bool]) { if ($Value) { return 'true' } else { return 'false' } }
    if ($Value -is [string]) {
        return '"' + $Value.Replace('\', '\\').Replace('"', '\"') + '"'
    }

    $invariant = [System.Globalization.CultureInfo]::InvariantCulture
    # ConvertFrom-Json turns date-like strings into dates on some hosts.
    if ($Value -is [datetime]) { return '"' + $Value.ToString('o', $invariant) + '"' }
    # 'R': the default format drops digits in Windows PowerShell 5.1.
    if ($Value -is [double] -or $Value -is [single]) { return $Value.ToString('R', $invariant) }
    if ($Value -is [int] -or $Value -is [long] -or $Value -is [decimal] -or
        $Value -is [bigint]) {
        return $Value.ToString($invariant)
    }

    if ($Value -is [System.Collections.IList]) {
        $items = foreach ($item in $Value) { ConvertTo-CanonicalJson $item }
        return '[' + (@($items) -join ',') + ']'
    }

    # Sorts by ordinal, and unlike @{} keeps names apart that differ in case.
    $members = [System.Collections.Generic.SortedDictionary[string, object]]::new([System.StringComparer]::Ordinal)
    if ($Value -is [System.Collections.IDictionary]) {
        # Not .Keys: an entry named 'Keys' would shadow it.
        foreach ($entry in $Value.GetEnumerator()) { $members[[string]$entry.Key] = $entry.Value }
    } elseif ($Value -is [System.Management.Automation.PSCustomObject]) {
        foreach ($property in $Value.PSObject.Properties) { $members[$property.Name] = $property.Value }
    } else {
        throw "Cannot hash a value of type $($Value.GetType().FullName)."
    }

    $pairs = foreach ($entry in $members.GetEnumerator()) {
        (ConvertTo-CanonicalJson $entry.Key) + ':' + (ConvertTo-CanonicalJson $entry.Value)
    }
    return '{' + (@($pairs) -join ',') + '}'
}

function Get-Sha256Hex {
    [CmdletBinding()] param([Parameter(Mandatory)][AllowEmptyCollection()][byte[]]$Bytes)
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try { return [System.BitConverter]::ToString($sha.ComputeHash($Bytes)).Replace('-', '').ToLowerInvariant() }
    finally { $sha.Dispose() }
}

function Get-CanonicalHash {
    [CmdletBinding()] param($Value)
    return Get-Sha256Hex -Bytes ([System.Text.Encoding]::UTF8.GetBytes((ConvertTo-CanonicalJson $Value)))
}

function Get-DeckBuildHash {
    <#
        Returns @{ Build; Pages } for a staged bundle: Pages maps each page id
        to the hash of its manifest and images, Build covers every file of the
        bundle plus the script launchers, which live outside it.

        Files count by content and by path inside the bundle. The staging folder
        has a random name, so no full path may get in.
    #>
    [CmdletBinding()] param(
        [Parameter(Mandatory)][string]$BundleDir,
        [Parameter(Mandatory)][System.Collections.IDictionary]$PageGuids,
        [Parameter(Mandatory)][System.Collections.IDictionary]$Launchers
    )

    $files = @{}
    # .NET, not Get-ChildItem: these paths are guaranteed to start with
    # $BundleDir as given, while FullName may expand an 8.3 short name in it.
    foreach ($path in [System.IO.Directory]::GetFiles($BundleDir, '*', [System.IO.SearchOption]::AllDirectories)) {
        $relative = $path.Substring($BundleDir.Length).TrimStart('\', '/').Replace('\', '/')
        if ([System.IO.Path]::GetFileName($path) -eq 'manifest.json') {
            $manifest = Read-DeckJson -Path $path
            if ($null -eq $manifest) { throw "Cannot hash the build: $relative is not readable JSON." }
            $files[$relative] = Get-CanonicalHash $manifest
        } else {
            $files[$relative] = Get-Sha256Hex -Bytes ([System.IO.File]::ReadAllBytes($path))
        }
    }

    $pageIds = [System.Collections.Generic.List[string]]::new()
    foreach ($entry in $PageGuids.GetEnumerator()) { $pageIds.Add($entry.Key) }
    $pageIds.Sort([System.StringComparer]::Ordinal)

    $pages = [ordered]@{}
    foreach ($pageId in $pageIds) {
        $prefix = "Profiles/$($PageGuids[$pageId].ToUpperInvariant())/"
        $pageFiles = @{}
        foreach ($entry in $files.GetEnumerator()) {
            if ($entry.Key.StartsWith($prefix, [System.StringComparison]::Ordinal)) {
                $pageFiles[$entry.Key.Substring($prefix.Length)] = $entry.Value
            }
        }
        $pages[$pageId] = Get-CanonicalHash $pageFiles
    }

    $launcherFiles = @{}
    foreach ($entry in $Launchers.GetEnumerator()) {
        $launcherFiles[[System.IO.Path]::GetFileName($entry.Key)] = $entry.Value
    }

    return [ordered]@{
        Build = Get-CanonicalHash @{ bundle = $files; launchers = $launcherFiles }
        Pages = $pages
    }
}
