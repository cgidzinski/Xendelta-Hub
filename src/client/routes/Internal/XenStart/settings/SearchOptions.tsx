import { useState } from "react";
import { Box, Button, IconButton, List, ListItem, ListItemText, Typography } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import { SEARCH_WIDTH, type WidgetOf } from "@shared/xenstart";
import { findEngine, SEARCH_ENGINES, type SearchEngine } from "@shared/xenstartSearch";
import { editWidget, findWidget, removeEngine, saveEngine } from "@shared/xenstartEdit";
import type { EditXenStart } from "../../../../hooks/xenstart/useXenStartEditor";
import EngineDialog from "./EngineDialog";
import { Group, SelectField, SliderField, SwitchField } from "./fields";

interface Props {
  search: WidgetOf<"search">;
  /** The person's own engines, which every search box can use. */
  engines: SearchEngine[];
  edit: EditXenStart;
}

export default function SearchOptions({ search, engines, edit }: Props) {
  const [dialog, setDialog] = useState<{ engine: SearchEngine | null } | null>(null);
  const choices = [...engines, ...SEARCH_ENGINES];

  return (
    <>
      <SelectField
        label="Search engine"
        value={findEngine(engines, search.engine).id}
        options={choices.map(({ id }) => id)}
        labels={Object.fromEntries(choices.map(({ id, name }) => [id, name]))}
        onChange={(engine) => edit((config) => editWidget(config, search, { engine }))}
      />
      <SwitchField
        label="Open results in a new tab"
        checked={search.newTab}
        onChange={(newTab) => edit((config) => editWidget(config, search, { newTab }))}
      />
      <SwitchField
        label="Full width"
        checked={search.wide}
        onChange={(wide) => edit((config) => editWidget(config, search, { wide }))}
      />
      {!search.wide && (
        <Box>
          <SliderField
            label="Width"
            unit="px"
            value={search.width}
            {...SEARCH_WIDTH}
            onChange={(width) => edit((config) => editWidget(config, search, { width }), { key: `${search.id}-width` })}
          />
          <Typography variant="caption" color="text.secondary">
            If there isn't room for it, the box gets narrower to fit. There is less room while you edit.
          </Typography>
        </Box>
      )}
      <Group title="Your search engines">
        {engines.length > 0 && (
          <List dense disablePadding aria-label="Your search engines">
            {engines.map((engine) => (
              <ListItem
                key={engine.id}
                disableGutters
                sx={{ pr: 10 }}
                secondaryAction={
                  <>
                    <IconButton size="small" aria-label={`Edit ${engine.name}`} onClick={() => setDialog({ engine })}>
                      <EditOutlinedIcon fontSize="small" />
                    </IconButton>
                    <IconButton
                      size="small"
                      aria-label={`Remove ${engine.name}`}
                      onClick={() => edit((config) => removeEngine(config, engine.id))}
                    >
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </>
                }
              >
                <ListItemText
                  primary={engine.name}
                  secondary={engine.url}
                  slotProps={{ primary: { noWrap: true }, secondary: { noWrap: true } }}
                />
              </ListItem>
            ))}
          </List>
        )}
        <Button startIcon={<AddIcon />} onClick={() => setDialog({ engine: null })} sx={{ alignSelf: "flex-start" }}>
          Add search engine
        </Button>
      </Group>
      {dialog && (
        <EngineDialog
          engine={dialog.engine}
          others={engines.filter(({ id }) => id !== dialog.engine?.id)}
          onClose={() => setDialog(null)}
          onSave={(engine) => {
            const added = !dialog.engine;
            edit((config) => {
              const saved = saveEngine(config, engine);
              // One added from a search box is for that box, if it is still there.
              return added && findWidget(saved.layout, search.id)
                ? editWidget(saved, search, { engine: engine.id })
                : saved;
            });
            setDialog(null);
          }}
        />
      )}
    </>
  );
}
