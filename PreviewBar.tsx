import React, { useEffect, useState } from "react";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Slider from "@mui/material/Slider";
import Headphones from "@mui/icons-material/HeadphonesRounded";
import Close from "@mui/icons-material/CloseRounded";
import VolumeDown from "@mui/icons-material/VolumeDownRounded";

import {
  usePreview,
  previewPosition,
  seekPreview,
  setPreviewVolume,
  stopPreview,
} from "./previewStore";

function formatTime(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

type PreviewBarProps = {
  /** Troca a música do Discord pela prévia: fadeMs 0 = na hora */
  onSwitch: (fadeMs: number) => void;
};

/** Barra do Modo fone: a "segunda música", com posição e volume próprios (só no fone) */
export function PreviewBar({ onSwitch }: PreviewBarProps) {
  const preview = usePreview();
  const [, setTick] = useState(0);
  // enquanto arrasta a barra de posição, mostra o ponto arrastado (só aplica ao soltar)
  const [dragging, setDragging] = useState<number | null>(null);

  useEffect(() => {
    if (!preview) {
      return;
    }
    const timer = setInterval(() => setTick((t) => t + 1), 500);
    return () => clearInterval(timer);
  }, [preview]);

  if (!preview) {
    return null;
  }

  const position = dragging ?? previewPosition(preview);
  const duration = preview.duration || Math.max(position, 1);

  return (
    <Stack
      gap={0.5}
      sx={{
        mb: 1,
        p: 1,
        borderRadius: 2,
        backgroundColor: "rgba(83, 32, 192, 0.35)",
      }}
    >
      <Stack direction="row" alignItems="center" gap={1}>
        <Headphones color="secondary" />
        <Stack sx={{ minWidth: 0, flexGrow: 1 }}>
          <Typography variant="caption" color="text.secondary">
            No fone: atual à esquerda · prévia à direita
          </Typography>
          <Typography noWrap>{preview.track.title}</Typography>
        </Stack>
        <Tooltip title="A música atual sai devagar e a prévia entra devagar no Discord, do ponto em que está">
          <Button variant="outlined" size="small" onClick={() => onSwitch(6000)}>
            Trocar devagar
          </Button>
        </Tooltip>
        <Tooltip title="Corta a música atual e a prévia entra na hora no Discord, do ponto em que está">
          <Button variant="contained" size="small" onClick={() => onSwitch(0)}>
            Trocar na hora
          </Button>
        </Tooltip>
        <Tooltip title="Parar a prévia">
          <IconButton aria-label="Parar a prévia" onClick={stopPreview}>
            <Close />
          </IconButton>
        </Tooltip>
      </Stack>
      <Stack direction="row" alignItems="center" gap={1.5}>
        <Typography variant="caption" sx={{ minWidth: 36, textAlign: "right" }}>
          {formatTime(position)}
        </Typography>
        <Slider
          size="small"
          aria-label="Posição da prévia"
          value={Math.min(position, duration)}
          min={0}
          max={duration}
          step={1}
          onChange={(_, value) => setDragging(value as number)}
          onChangeCommitted={(_, value) => {
            seekPreview(value as number);
            setDragging(null);
          }}
          sx={{ flexGrow: 1 }}
        />
        <Typography variant="caption" sx={{ minWidth: 36 }}>
          {preview.duration ? formatTime(preview.duration) : "--:--"}
        </Typography>
        <Tooltip title="Volume da prévia (só no seu fone)">
          <VolumeDown fontSize="small" />
        </Tooltip>
        <Slider
          size="small"
          aria-label="Volume da prévia, só no fone"
          value={preview.volume}
          min={0}
          max={1}
          step={0.01}
          onChange={(_, value) => setPreviewVolume(value as number)}
          sx={{ width: 110 }}
        />
      </Stack>
    </Stack>
  );
}
