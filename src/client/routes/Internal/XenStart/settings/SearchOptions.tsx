import { useState } from "react";
import { Button, IconButton, List, ListItem, ListItemText } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import { allEngines, type SearchEngine, type SearchSettings } from "@shared/xenstartSearch";
import { removeEngine, saveEngine } from "@shared/xenstartEdit";
import type { EditXenStart } from "../../../../hooks/xenstart/useXenStartEditor";
import EngineDialog from "./EngineDialog";
import { SelectField, SwitchField } from "./fields";

export default function SearchOptions({ search, edit }: { search: SearchSettings; edit: EditXenStart }) {
  const [dialog, setDialog] = useState<{ engine: SearchEngine | null } | null>(null);
  const engines = allEngines(search);
  const set = (patch: Partial<SearchSettings>) =>
    edit((config) => ({ ...config, search: { ...config.search, ...patch } }));

  return (
    <>
      <SelectField
        label="Default search engine"
        value={search.engine}
        options={engines.map(({ id }) => id)}
        labels={Object.fromEntries(engines.map(({ id, name }) => [id, name]))}
        onChange={(engine) => set({ engine })}
      />
      <SwitchField
        label="Pick an engine in the search box"
        checked={search.switcher}
        onChange={(switcher) => set({ switcher })}
      />
      <SwitchField
        label="Keywords, like “w cats” for Wikipedia"
        checked={search.keywords}
        onChange={(keywords) => set({ keywords })}
      />
      <SwitchField label="Open results in a new tab" checked={search.newTab} onChange={(newTab) => set({ newTab })} />
      {search.custom.length > 0 && (
        <List dense disablePadding aria-label="Your search engines">
          {search.custom.map((engine) => (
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
                secondary={engine.keyword ? `Keyword: ${engine.keyword}` : engine.url}
                slotProps={{ primary: { noWrap: true }, secondary: { noWrap: true } }}
              />
            </ListItem>
          ))}
        </List>
      )}
      <Button startIcon={<AddIcon />} onClick={() => setDialog({ engine: null })} sx={{ alignSelf: "flex-start" }}>
        Add search engine
      </Button>
      {dialog && (
        <EngineDialog
          engine={dialog.engine}
          others={search.custom.filter(({ id }) => id !== dialog.engine?.id)}
          onClose={() => setDialog(null)}
          onSave={(engine) => {
            edit((config) => saveEngine(config, engine));
            setDialog(null);
          }}
        />
      )}
    </>
  );
}
