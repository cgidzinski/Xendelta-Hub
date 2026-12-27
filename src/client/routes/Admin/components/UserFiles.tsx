import { useState } from "react";
import { Box, Typography } from "@mui/material";
import type { AdminUserFile } from "@shared/admin";
import ErrorDisplay from "../../../components/ErrorDisplay";
import { useAdminUserFiles } from "../../../hooks/admin/useAdminData";
import { formatFileSize } from "../../../utils/fileUtils";
import { shortDate } from "../adminFormat";
import DataTable, { Pager, type Column } from "./DataTable";
import StatusChip from "./StatusChip";

const columns: Column<AdminUserFile>[] = [
  {
    key: "name",
    header: "File",
    render: (f) => (
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
        <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
          {f.name}
        </Typography>
        {f.inTrash && <StatusChip label="In Trash" tone="default" />}
      </Box>
    ),
  },
  { key: "place", header: "Where", width: 160, render: (f) => <Typography variant="body2">{f.place}</Typography> },
  {
    key: "type",
    header: "Type",
    width: 200,
    render: (f) => (
      <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
        {f.mimeType}
      </Typography>
    ),
  },
  {
    key: "size",
    header: "Size",
    width: 110,
    render: (f) => <Typography variant="body2">{formatFileSize(f.size)}</Typography>,
  },
  {
    key: "added",
    header: "Added",
    width: 140,
    render: (f) => <Typography variant="body2">{shortDate(f.createdAt)}</Typography>,
  },
];

/** What a person has stored, largest first. Names and sizes only: an admin can't open the files from here. */
export default function UserFiles({ userId }: { userId: string }) {
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch } = useAdminUserFiles(userId, page);

  if (isError) return <ErrorDisplay error={error} title="Couldn't load their files" onRetry={() => refetch()} />;
  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        Largest first. You can see what is stored, but not open it.
      </Typography>
      <DataTable
        columns={columns}
        rows={data?.items}
        rowKey={(f) => f._id}
        loading={isLoading}
        emptyTitle="No files"
        emptyDescription="This person hasn't stored anything."
      />
      {data && <Pager page={page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}
    </Box>
  );
}
