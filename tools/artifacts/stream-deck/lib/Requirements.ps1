<#
    What the specs need from the machine: plugins and commands.

    A key whose plugin is not installed is dead, and the app is the only one that
    shows it. So this file looks for what is missing. It only reports: a missing
    plugin never stops a build and never removes a key.

    Where plugins are, from Elgato's own packages on npm:
      - @elgato/cli 1.10.8 lists the installed plugins from the folders in
        %APPDATA%\Elgato\StreamDeck\Plugins, which is next to ProfilesV3, and
        takes the UUID of each from the folder name.
      - docs/commands/link.mdx in it: "The directory name must reflect the UUID
        of your plugin and be suffixed with .sdPlugin".

    What comes with the app: its own actions (hotkey, website, folder, ...) are no
    plugins in that folder. All of them that were harvested from a real profile
    carry com.elgato.streamdeck.* (Actions.ps1), so that prefix is not looked up.
    Elgato publishes no list of what else it ships. Every other UUID is looked up,
    and the message says only that the folder is not there.
#>

Set-StrictMode -Version Latest

$script:BUILT_IN_PLUGINS = 'com.elgato.streamdeck.*'

function Get-DeckPluginNeed {
    <#
        Every plugin the model needs: listed in requires.plugins, or behind a
        plugin key that the build really makes. Reading the keys too is what
        finds the plugin of a pack that forgot 'requires'.

        Returns @{ Needs = uuid -> @{ Uuid; Name; Packs; UsedBy }; Unnamed =
        template id -> keys }. Unnamed holds the templates that keys use and
        that do not say which plugin they belong to.
    #>
    [CmdletBinding()] param([Parameter(Mandatory)]$Model)

    $needs   = [ordered]@{}
    $unnamed = [ordered]@{}

    foreach ($uuid in $Model.Requires.plugins.Keys) {
        if ($uuid -like $script:BUILT_IN_PLUGINS) { continue }
        $needs[$uuid] = @{ Uuid = $uuid; Name = $null; Packs = @($Model.Requires.plugins[$uuid]); UsedBy = @() }
    }

    foreach ($page in $Model.Pages.Values) {
        foreach ($coord in $page.Keys.Keys) {
            $action = Get-SpecProperty $page.Keys[$coord] 'action'
            if ((Get-SpecProperty $action 'type') -ne 'plugin') { continue }

            # An unknown or missing template is an error of the build, not of the machine.
            $id = [string](Get-SpecProperty $action 'plugin')
            $template = Get-SpecProperty $Model.Plugins $id
            if ($null -eq $template) { continue }

            $label = "$($page.Id) [$coord]"
            $uuid  = [string](Get-SpecProperty (Get-SpecProperty $template 'manifest') 'UUID')
            if (-not $uuid) {
                if ((Get-SpecProperty $template 'uuid') -like $script:BUILT_IN_PLUGINS) { continue }
                $unnamed[$id] = @(Get-SpecProperty $unnamed $id @()) + $label
                continue
            }
            if ($uuid -like $script:BUILT_IN_PLUGINS) { continue }

            if (-not $needs.Contains($uuid)) {
                $needs[$uuid] = @{ Uuid = $uuid; Name = $null; Packs = @(); UsedBy = @() }
            }
            $need = $needs[$uuid]
            $pack = $page.Pack
            if ($page.KeyPacks.ContainsKey($coord)) { $pack = $page.KeyPacks[$coord].Pack }
            if ($need.Packs -notcontains $pack) { $need.Packs += $pack }
            $need.UsedBy += $label
        }
    }

    # Any template knows the name, also one that no key uses.
    foreach ($template in $Model.Plugins.Values) {
        $manifest = Get-SpecProperty $template 'manifest'
        $uuid = [string](Get-SpecProperty $manifest 'UUID')
        if ($uuid -and $needs.Contains($uuid) -and -not $needs[$uuid].Name) {
            $needs[$uuid].Name = Get-SpecProperty $manifest 'Name'
        }
    }

    return @{ Needs = $needs; Unnamed = $unnamed }
}

function Get-DeckPluginFolder {
    <#
        The folder names in the Plugins folder next to $ProfilesRoot, as
        @{ Dir; Names; Problem }. Names is $null when they could not be read, and
        Problem says why. A linked plugin (streamdeck link) is a link in there,
        and counts.
    #>
    [CmdletBinding()] param([Parameter(Mandatory)][string]$ProfilesRoot)

    $parent = Split-Path -Parent (Resolve-Path -LiteralPath $ProfilesRoot).ProviderPath
    if (-not $parent) { return @{ Dir = $null; Names = $null; Problem = "$ProfilesRoot has no parent folder" } }

    $dir = Join-Path $parent 'Plugins'
    if (-not (Test-Path -LiteralPath $dir -PathType Container)) {
        return @{ Dir = $dir; Names = $null; Problem = "there is no folder $dir" }
    }
    try {
        $names = @(Get-ChildItem -LiteralPath $dir -Directory -Force -ErrorAction Stop | ForEach-Object { $_.Name })
    } catch {
        return @{ Dir = $dir; Names = $null; Problem = "$dir could not be read ($($_.Exception.Message))" }
    }
    return @{ Dir = $dir; Names = $names; Problem = $null }
}

function Resolve-DeckRequirements {
    <#
        Checks requires.plugins, the plugins of the keys and requires.bin.

        Returns @{ MissingPlugins; MissingBin; Warnings }. MissingPlugins is
        $null when plugins are needed but could not be checked, so that an empty
        array always means that none is missing. The caller logs the warnings.
        mctl shows only the message of a log event, so each one is complete.
    #>
    [CmdletBinding()] param(
        [Parameter(Mandatory)]$Model,
        [Parameter(Mandatory)][string]$ProfilesRoot
    )

    $warnings = [System.Collections.Generic.List[string]]::new()
    $missingPlugins = @()
    $found = Get-DeckPluginNeed -Model $Model

    if ($found.Needs.Count -gt 0) {
        $folder = Get-DeckPluginFolder -ProfilesRoot $ProfilesRoot
        if ($null -eq $folder.Names) {
            $missingPlugins = $null
            $warnings.Add("The plugins that the specs need could not be checked: $($folder.Problem). " +
                'Look in the Stream Deck app whether these are installed: ' + (@($found.Needs.Keys) -join ', ') + '.')
        } else {
            foreach ($need in $found.Needs.Values) {
                # -contains ignores case, as Windows does for folder names.
                if ($folder.Names -contains "$($need.Uuid).sdPlugin") { continue }

                $missingPlugins += [ordered]@{
                    uuid = $need.Uuid; name = $need.Name; packs = @($need.Packs); keys = @($need.UsedBy)
                }
                $title = $need.Uuid
                if ($need.Name) { $title = "'$($need.Name)' ($($need.Uuid))" }
                $users = "Needed by pack '$($need.Packs -join "', '")'"
                if ($need.UsedBy.Count -gt 0) { $users += ", keys: $($need.UsedBy -join ', ')" }
                $warnings.Add("Plugin ${title} is not installed: $($folder.Dir) has no folder $($need.Uuid).sdPlugin. " +
                    "$users. Install it in the Stream Deck app; until then its keys do nothing.")
            }
        }
    }

    foreach ($id in $found.Unnamed.Keys) {
        $warnings.Add("Cannot check the plugin of $(@($found.Unnamed[$id]) -join ', '): the spec has no " +
            "plugins.$id.manifest.UUID. Copy the manifest of the plugin into the template.")
    }

    $missingBin = @()
    foreach ($name in $Model.Requires.bin.Keys) {
        if (Resolve-DeckApp -Definition @{ command = $name }) { continue }
        $missingBin += $name
        $warnings.Add("Command '$name' was not found in PATH. " +
            "Needed by pack '$(@($Model.Requires.bin[$name]) -join "', '")' (requires.bin).")
    }

    return @{ MissingPlugins = $missingPlugins; MissingBin = $missingBin; Warnings = $warnings.ToArray() }
}
