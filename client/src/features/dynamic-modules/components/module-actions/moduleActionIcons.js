import MailIcon from '@mui/icons-material/Mail';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import UploadIcon from '@mui/icons-material/Upload';
import DownloadIcon from '@mui/icons-material/Download';
import SyncIcon from '@mui/icons-material/Sync';
import SendIcon from '@mui/icons-material/Send';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import TransformIcon from '@mui/icons-material/Transform';

// Icons a module action definition can name in its `icon` property (server/moduleActions)
const ICONS = {
    mail: MailIcon,
    person_add: PersonAddIcon,
    upload: UploadIcon,
    download: DownloadIcon,
    sync: SyncIcon,
    send: SendIcon,
    convert: TransformIcon
};

export const getModuleActionIcon = (name) => ICONS[name] || AutoFixHighIcon;
