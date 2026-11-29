import { useEffect, useState } from "react";
import { Autocomplete, Box, Button, MenuItem, TextField } from "@mui/material";
import { useSnackbar } from "notistack";
import {
  COMMUNITY_CATEGORY_MAX,
  COMMUNITY_CHANNEL_NAME_MAX,
  COMMUNITY_CHANNEL_TOPIC_MAX,
  SLOWMODE_OPTIONS,
  type CommunityChannel,
} from "@shared/communities";
import { CALL_MAX_PARTICIPANTS, VOICE_BITRATE_OPTIONS, voiceBitrate } from "@shared/calls";
import ResponsiveDialog from "../../../../components/ui/ResponsiveDialog";
import { useCommunityAdmin } from "../../../../hooks/communities/useCommunityAdmin";

interface Props {
  open: boolean;
  onClose: () => void;
  communityId: string;
  channel: CommunityChannel | undefined;
  categories: string[];
}

/** The limits a voice channel can pick from (0 is none of its own). The server takes any number from 2 up. */
const USER_LIMITS = [0, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, CALL_MAX_PARTICIPANTS] as const;

/**
 * Rename a channel, change its topic, or move it to another category. A text channel also has slowmode; a voice channel,
 * how many people fit and how good it sounds.
 */
export default function EditChannelDialog({ open, onClose, communityId, channel, categories }: Props) {
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [category, setCategory] = useState("");
  const [slowmode, setSlowmode] = useState(0);
  const [userLimit, setUserLimit] = useState(0);
  const [bitrate, setBitrate] = useState<number>(voiceBitrate(0));
  const voice = channel?.kind === "voice";
  const admin = useCommunityAdmin(communityId);
  const { enqueueSnackbar } = useSnackbar();

  useEffect(() => {
    if (channel) {
      setName(channel.name);
      setTopic(channel.topic);
      setCategory(channel.category);
      setSlowmode(channel.slowmodeSeconds ?? 0);
      setUserLimit(channel.userLimit ?? 0);
      setBitrate(voiceBitrate(channel.audioBitrate));
    }
  }, [channel]);

  const trimmed = name.trim();
  const changed =
    !!channel &&
    (trimmed !== channel.name ||
      topic.trim() !== channel.topic ||
      category.trim() !== channel.category ||
      slowmode !== (channel.slowmodeSeconds ?? 0) ||
      (voice && (userLimit !== (channel.userLimit ?? 0) || bitrate !== voiceBitrate(channel.audioBitrate))));
  const submit = () => {
    if (!channel || !trimmed || !changed) return;
    admin.updateChannel.mutate(
      {
        channelId: channel._id,
        name: trimmed,
        topic: topic.trim(),
        category: category.trim(),
        slowmodeSeconds: slowmode,
        ...(voice ? { userLimit, audioBitrate: bitrate } : {}),
      },
      {
        onSuccess: onClose,
        onError: (e: any) =>
          enqueueSnackbar(e?.response?.data?.message || e?.message || "Couldn't save the channel", {
            variant: "error",
          }),
      },
    );
  };

  return (
    <ResponsiveDialog
      open={open}
      onClose={onClose}
      title="Edit channel"
      maxWidth="xs"
      actions={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="contained" onClick={submit} disabled={!trimmed || !changed || admin.updateChannel.isPending}>
            Save
          </Button>
        </>
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
        <TextField
          autoFocus
          fullWidth
          size="small"
          label="Channel name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          slotProps={{ htmlInput: { maxLength: COMMUNITY_CHANNEL_NAME_MAX } }}
        />
        <TextField
          fullWidth
          size="small"
          label="Topic"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          slotProps={{ htmlInput: { maxLength: COMMUNITY_CHANNEL_TOPIC_MAX } }}
        />
        <Autocomplete
          freeSolo
          size="small"
          options={categories}
          inputValue={category}
          onInputChange={(_e, value) => setCategory(value.slice(0, COMMUNITY_CATEGORY_MAX))}
          renderInput={(params) => <TextField {...params} label="Category (empty for none)" />}
        />
        {voice && (
          <TextField
            select
            fullWidth
            size="small"
            label="People at once"
            value={userLimit}
            onChange={(e) => setUserLimit(Number(e.target.value))}
            helperText="When it is full, nobody else can join until someone leaves."
          >
            {USER_LIMITS.map((n) => (
              <MenuItem key={n} value={n}>
                {n === 0 ? `No limit (up to ${CALL_MAX_PARTICIPANTS})` : `${n} people`}
              </MenuItem>
            ))}
          </TextField>
        )}
        {voice && (
          <TextField
            select
            fullWidth
            size="small"
            label="Sound quality"
            value={bitrate}
            onChange={(e) => setBitrate(Number(e.target.value))}
            helperText="Higher sounds clearer and costs the community more while people talk."
          >
            {VOICE_BITRATE_OPTIONS.map((o) => (
              <MenuItem key={o.bps} value={o.bps}>
                {o.label}
              </MenuItem>
            ))}
          </TextField>
        )}
        {!voice && (
          <TextField
            select
            fullWidth
            size="small"
            label="Slowmode"
            value={slowmode}
            onChange={(e) => setSlowmode(Number(e.target.value))}
            helperText="How long each person waits between messages. People who manage messages don't wait."
          >
            {SLOWMODE_OPTIONS.map((o) => (
              <MenuItem key={o.seconds} value={o.seconds}>
                {o.label}
              </MenuItem>
            ))}
          </TextField>
        )}
      </Box>
    </ResponsiveDialog>
  );
}
