# PJX Sim review checklist (2026-12-19)

Sheet: https://claude.ai/artifact/VsyuhWM35eJuGP8QEVPyPX
Galing sa review laban sa Mapping Matter at VIOSO. Wala pang nagagawa rito. I-tick kapag tapos na at gumagana gaya ng nakasulat. Estimate lang ang brightness, hindi sukat sa site.

## Gawing smooth
- [x] 1. Compact na toolbar: sa 1366 px kita lahat ng tools (hindi na putol ang Organise), 3D view ang pinakamalaki.
- [x] 2. Isang row ng view controls: views, analysis modes, grid, beams at saved views sa iisang bar.
- [x] 3. Library bilang tab sa kaliwang panel: hindi na natatakpan ang view at beam labels.
- [x] 4. Pare-parehong laki ng text sa toolbar, panels at inspector.
- [x] 5. Hindi na tinatakpan ng tooltip ang button nito.
- [x] 6. Smooth ang drag kahit 16+ projectors sa Mac (magaan habang nagda-drag, buong detalye pagbitaw).
- [x] 7. Mas mabilis magbukas: PDF reader, SKP importer at WebGPU, ilo-load lang kapag kailangan.

## Tanggalin
- [x] 8. "Example sprinkle" panel, wala na sa inspector bilang default.
- [ ] 9. Natirang secret-sealing files (seal.cjs, pk.json, libsodium), wala na sa kahit anong branch (public ang repo).
- [ ] 10. Lahat ng work branches, isinama sa main.

## Idagdag (kulang)
- [ ] 11. Projector stacks (2–3 naka-stack, pinagsama ang lumens, isang unit).
- [ ] 12. Brightness per surface: min / avg / max, histogram, lux / nits / ft-L / fc (estimate).
- [ ] 13. Screen gain bawat surface, ambient light, contrast ratio.
- [ ] 14. Export: scene OBJ / GLB, equipment list (CSV / PDF), previz fly-through video.
- [ ] 15. Floor plan import: PDF o image sa sahig sa 1:1.
- [ ] 16. Mas malaking projector library (Epson, Barco, Christie, Sony, NEC...).
- [ ] 17. Projection mirrors.
- [ ] 18. Truss at mounts.
- [ ] 19. Auto-optimise: mungkahing bilang, model, lens at puwesto para sa target na brightness at pixel size.
- [ ] 20. Warp at blend preview.
- [ ] 21. Share links at sabay na pag-edit (kailangan ng hosting, kumpirmahin muna kay Edgar).
