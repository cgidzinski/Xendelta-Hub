import { useNavigate } from "react-router-dom";
import { Button, Stack } from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import LogoutIcon from "@mui/icons-material/Logout";
import { useSnackbar } from "notistack";
import SectionCard from "../../../../components/ui/SectionCard";
import { useConfirm } from "../../../../components/ui/ConfirmProvider";
import { useAuth } from "../../../../contexts/AuthContext";
import {
  useDeleteXenForm,
  useDuplicateXenForm,
  useRemoveFormMember,
  type XenFormDetail,
} from "../../../../hooks/xenforms/useXenForms";

/** Copy the form, delete it (owner), or leave it (anyone else). */
export default function DangerZone({ form }: { form: XenFormDetail }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { enqueueSnackbar } = useSnackbar();
  const confirm = useConfirm();
  const duplicate = useDuplicateXenForm();
  const remove = useDeleteXenForm();
  const leave = useRemoveFormMember(form._id);
  const owner = form.my_role === "owner";
  const canEdit = owner || form.my_role === "editor";
  const fail = (e: any) => enqueueSnackbar(e?.message ?? "Something went wrong", { variant: "error" });

  const copy = () =>
    duplicate.mutate(form._id, {
      onSuccess: (copy) => {
        enqueueSnackbar("Form copied", { variant: "success" });
        navigate(`/internal/xenforms/${copy._id}`);
      },
      onError: fail,
    });

  const del = async () => {
    const ok = await confirm({
      title: `Delete "${form.name}"?`,
      message: `Its ${form.response_count} ${form.response_count === 1 ? "response" : "responses"}, its pictures and its link go too. This can't be undone.`,
      confirmLabel: "Delete form",
    });
    if (!ok) return;
    remove.mutate(form._id, {
      onSuccess: () => {
        enqueueSnackbar("Form deleted", { variant: "success" });
        navigate("/internal/xenforms");
      },
      onError: fail,
    });
  };

  const goodbye = async () => {
    if (!user) return;
    const ok = await confirm({
      title: `Leave "${form.name}"?`,
      message: "You'll no longer see this form or its answers unless someone adds you again.",
      confirmLabel: "Leave",
    });
    if (!ok) return;
    leave.mutate(user.id, {
      onSuccess: () => {
        enqueueSnackbar("You left the form", { variant: "success" });
        navigate("/internal/xenforms");
      },
      onError: fail,
    });
  };

  return (
    <SectionCard title="Form" description="Copies get their own pictures and start with no responses." danger={owner}>
      <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }}>
        {canEdit && (
          <Button variant="outlined" startIcon={<ContentCopyIcon />} onClick={copy} disabled={duplicate.isPending}>
            Make a copy
          </Button>
        )}
        {owner ? (
          <Button
            color="error"
            variant="outlined"
            startIcon={<DeleteOutlineIcon />}
            onClick={del}
            disabled={remove.isPending}
          >
            Delete form
          </Button>
        ) : (
          <Button
            color="error"
            variant="outlined"
            startIcon={<LogoutIcon />}
            onClick={goodbye}
            disabled={leave.isPending}
          >
            Leave form
          </Button>
        )}
      </Stack>
    </SectionCard>
  );
}
