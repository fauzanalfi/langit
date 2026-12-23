"use client";

import { Bookmark, LocateFixed, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { EmergencyAlert } from "@/lib/emergency-alerts";
import {
  MAX_SAVED_LOCATIONS,
  removeSavedLocation,
  SAVED_LABEL_PRESETS,
  updateSavedLocationLabel,
  type SavedLocation,
} from "@/lib/saved-locations";
import type { Village } from "@/lib/types";
import { cn } from "@/lib/utils";
import { FEATURED_VILLAGES } from "@/lib/wilayah";

type SavedSnapshot = {
  temperature: number;
  weather: number;
  localDatetime: string;
};

type LocationSearchSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  adm4: string;
  forecastAvailable: boolean;
  isCurrentSaved: boolean;
  savedLocations: SavedLocation[];
  savedSnapshots: Record<string, SavedSnapshot>;
  savedAlertMap: Map<string, EmergencyAlert[]>;
  activeAlerts: EmergencyAlert[];
  savedFeedback: string | null;
  labelEditorAdm4: string | null;
  query: string;
  results: Village[];
  searching: boolean;
  locating: boolean;
  onQueryChange: (value: string) => void;
  onChooseVillage: (village: Village) => void;
  onLocate: () => void;
  onSaveCurrent: () => void;
  onLabelEditorChange: (adm4: string | null) => void;
};

export function LocationSearchSheet({
  open,
  onOpenChange,
  adm4,
  forecastAvailable,
  isCurrentSaved,
  savedLocations,
  savedSnapshots,
  savedAlertMap,
  activeAlerts,
  savedFeedback,
  labelEditorAdm4,
  query,
  results,
  searching,
  locating,
  onQueryChange,
  onChooseVillage,
  onLocate,
  onSaveCurrent,
  onLabelEditorChange,
}: LocationSearchSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[85dvh] max-w-lg overflow-y-auto rounded-t-3xl sm:bottom-6 sm:rounded-3xl"
      >
        <SheetHeader>
          <SheetTitle>Cari lokasi</SheetTitle>
          <SheetDescription>
            Prakiraan BMKG tersedia sampai tingkat kelurahan atau desa.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4 pb-6">
          <section className="space-y-2.5 rounded-2xl border bg-muted/35 p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-medium tracking-wide text-muted-foreground">
                LOKASI TERSIMPAN ({savedLocations.length}/{MAX_SAVED_LOCATIONS})
              </h3>
              {forecastAvailable && !isCurrentSaved ? (
                <button
                  type="button"
                  onClick={onSaveCurrent}
                  className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground transition hover:bg-primary/90"
                >
                  <Bookmark className="size-3" aria-hidden />
                  Simpan lokasi saat ini
                </button>
              ) : null}
            </div>

            {savedFeedback ? (
              <p className="rounded-xl bg-amber-500/15 px-2.5 py-1.5 text-xs text-foreground">
                {savedFeedback}
              </p>
            ) : null}

            {savedLocations.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Belum ada lokasi tersimpan. Simpan hingga {MAX_SAVED_LOCATIONS} kelurahan untuk
                memantau cuaca &amp; peringatan di rumah, kantor, atau rumah orang tua.
              </p>
            ) : (
              <ul className="space-y-2">
                {savedLocations.map((loc) => {
                  const isActiveLoc = loc.adm4 === adm4;
                  const snap = savedSnapshots[loc.adm4];
                  const locAlerts = isActiveLoc ? activeAlerts : (savedAlertMap.get(loc.adm4) ?? []);
                  const isEditing = labelEditorAdm4 === loc.adm4;

                  return (
                    <li key={loc.adm4} className="rounded-xl border bg-background p-2.5">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onChooseVillage(loc)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center gap-1.5">
                            {loc.label ? (
                              <Badge variant="secondary" className="rounded-full text-[10px]">
                                {loc.label}
                              </Badge>
                            ) : null}
                            <span className="truncate text-sm font-medium">{loc.desa}</span>
                            {locAlerts.length > 0 ? (
                              <span
                                className={cn(
                                  "size-2 shrink-0 rounded-full",
                                  locAlerts.some((alert) => alert.severity === "critical")
                                    ? "bg-red-500"
                                    : "bg-amber-400",
                                )}
                                title="Ada peringatan aktif"
                              />
                            ) : null}
                          </div>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {loc.kecamatan}, {loc.kotkab}
                            {snap && !isActiveLoc ? ` · ${Math.round(snap.temperature)}°C` : ""}
                          </p>
                        </button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 rounded-full px-2 text-[11px]"
                          onClick={() =>
                            onLabelEditorChange(labelEditorAdm4 === loc.adm4 ? null : loc.adm4)
                          }
                        >
                          Label
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="size-7 rounded-full text-muted-foreground hover:text-destructive"
                          aria-label={`Hapus ${loc.desa} dari lokasi tersimpan`}
                          onClick={() => {
                            removeSavedLocation(loc.adm4);
                            if (labelEditorAdm4 === loc.adm4) onLabelEditorChange(null);
                          }}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>

                      {isEditing ? (
                        <div className="mt-2 flex flex-wrap gap-1.5 border-t pt-2">
                          {SAVED_LABEL_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => {
                                updateSavedLocationLabel(
                                  loc.adm4,
                                  loc.label === preset ? undefined : preset,
                                );
                                onLabelEditorChange(null);
                              }}
                              className={cn(
                                "rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition",
                                loc.label === preset
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "bg-muted/40 text-foreground hover:bg-muted",
                              )}
                            >
                              {preset}
                            </button>
                          ))}
                          {loc.label ? (
                            <button
                              type="button"
                              onClick={() => {
                                updateSavedLocationLabel(loc.adm4, undefined);
                                onLabelEditorChange(null);
                              }}
                              className="rounded-full border px-2.5 py-0.5 text-[11px] text-muted-foreground hover:text-foreground"
                            >
                              Hapus label
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <Input
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Cari kelurahan, kecamatan, atau kota"
            autoFocus
          />
          <Button variant="outline" className="w-full" onClick={onLocate} disabled={locating}>
            <LocateFixed />
            {locating ? "Mencari lokasi..." : "Gunakan lokasi saya"}
          </Button>
          <div className="flex flex-wrap gap-2">
            {FEATURED_VILLAGES.map((village) => (
              <Button
                key={village.adm4}
                variant="secondary"
                size="sm"
                onClick={() => onChooseVillage(village)}
              >
                {village.kotkab.replace("Kota Administrasi ", "").replace("Kota ", "")}
              </Button>
            ))}
          </div>
          <div className="max-h-72 overflow-y-auto">
            {query.trim().length < 2 ? (
              <p className="text-sm text-muted-foreground">Ketik minimal 2 huruf untuk mencari.</p>
            ) : searching ? (
              <p className="text-sm text-muted-foreground">Mencari...</p>
            ) : results.length === 0 ? (
              <p className="text-sm text-muted-foreground">Tidak ada kelurahan yang cocok.</p>
            ) : (
              <ul className="divide-y">
                {results.map((village) => (
                  <li key={village.adm4}>
                    <button
                      type="button"
                      className="flex w-full flex-col py-3 text-left"
                      onClick={() => onChooseVillage(village)}
                    >
                      <span className="font-medium">{village.desa}</span>
                      <span className="text-sm text-muted-foreground">
                        {village.kecamatan}, {village.kotkab}, {village.provinsi}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
