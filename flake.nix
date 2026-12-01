{
  description = "SetGo — интервальный таймер (PWA)";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.05";

  outputs = {nixpkgs, ...}: let
    systems = ["aarch64-darwin" "x86_64-darwin" "x86_64-linux" "aarch64-linux"];
    forAllSystems = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
  in {
    devShells = forAllSystems (pkgs: {
      default = pkgs.mkShell {
        packages = with pkgs; [
          git
          nodejs_24
          vscode-langservers-extracted
          vtsls
        ];
      };
    });

    formatter = forAllSystems (pkgs: pkgs.alejandra);
  };
}
