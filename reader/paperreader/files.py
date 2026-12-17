"""Conservative sequence assembly, length checks and program structure checks.

The six-character identifier is not unique. Keep complete pages separate and
only join a single unambiguous sequence across consecutive pages.
"""

from collections import defaultdict
from itertools import product

from .optical import digest, valid, word
from .vendor.softstrip.format import parse


def basic_info(data):
    """Check the DOS length and the linked list. Return load address and line count."""
    if len(data) < 9 or len(data) - 2 != word(data[:2]):
        raise ValueError("invalid Applesoft length field")
    previous = -1
    pos = 2
    count = 0
    base = None
    while pos + 2 <= len(data):
        link = word(data[pos : pos + 2])
        if not link:
            if count:
                return {"address": base, "lines": count, "tail_bytes": len(data) - pos - 2}
            break
        if pos + 5 > len(data):
            break
        current = word(data[pos + 2 : pos + 4])
        end = data.find(b"\x00", pos + 4) + 1
        if current <= previous or not end:
            break
        if base is None:
            base = link - end + 2
        if not 0 < base < 0xC000 or link != base + end - 2 or link >= 0xC000:
            break
        count += 1
        previous = current
        pos = end
    raise ValueError("invalid Applesoft line links")


def mac_info(data):
    """The two Macintosh forks are rounded up to 128-byte blocks on disk."""
    if len(data) < 128 or data[0] or not 1 <= data[1] <= 63 or data[74] or data[82]:
        raise ValueError("invalid Macintosh file header")
    n = int.from_bytes(data[83:87], "big")
    r = int.from_bytes(data[87:91], "big")
    resources = 128 + 128 * ((n + 127) // 128)
    if not n + r or len(data) != resources + 128 * ((r + 127) // 128):
        raise ValueError("invalid Macintosh fork lengths")
    result = {
        "name": data[2 : 2 + data[1]].decode("mac_roman"),
        "data_bytes": n,
        "resource_bytes": r,
        "data_sha256": digest(data[128 : 128 + n]),
        "resource_sha256": digest(data[resources : resources + r]),
    }
    if not result["name"].isprintable():
        raise ValueError("invalid Macintosh filename")
    if data[65:73] == b"MSBCMSBB" and data[128:129] == b"\xf9":
        body = data[128 : 128 + n]
        i = 1
        count = 0
        while n - i > 3:
            size = int.from_bytes(body[i : i + 2], "big") & 0x7FFF
            if not 4 <= size <= 512 or i + size > n or body[i + size - 1]:
                raise ValueError("invalid Macintosh BASIC record length")
            count += 1
            i += size
        if not count or body[i:] != bytes(3):
            raise ValueError("invalid Macintosh BASIC ending")
        result["basic_records"] = count
    return result


def split(ordered):
    """Validate every sequence bit, including the end marker and full directory size."""
    for index, b in enumerate(ordered, 1):
        expected = index | (128 if index < len(ordered) else 0)
        if not valid(b) or b[12] != expected:
            raise ValueError("incomplete or repeated strip sequence")
    os_type, files, strips = parse(ordered)
    if any(strip.crc_ok is False for strip in strips):
        raise ValueError("optional CRC disagrees with the reader's CRC model")
    if not files:
        raise ValueError("empty directory")
    d = strips[0].body
    pos = 2
    for item in files:
        if not item.name or not item.data:
            raise ValueError("empty file or name")
        at = pos + 5 + len(item.name)
        pos = at + 2 + d[at + 1]
    actual = len(d) - pos + sum(len(part.body) for part in strips[1:])
    if actual != sum(len(f.data) for f in files):
        raise ValueError("strip contents do not match the directory size")
    return os_type, files


def describe(os_type, item, keys):
    payload = item.data
    if len(set(payload)) < 2:
        raise ValueError("repeated filler bytes")
    row = {
        "name": item.name,
        "positions": keys,
        "bytes": len(payload),
        "sha256": digest(payload),
        "os_type": os_type,
        "file_type": item.os_filetype,
        "format": "raw",
        "status": "unverified",
    }
    if os_type == 16 and item.os_filetype == 2:
        row.update(format="applesoft", basic=basic_info(payload))
    elif os_type == 21:
        mac = mac_info(payload)
        row.update(format="macbinary", mac=mac)
    return row


def assemble(positions, catalog=None):
    """Check entire candidate files against an optional set of known digests.

    An optical conflict is never resolved by picking individual bytes. If
    supplied, the catalog may select one complete, internally valid assembly.
    """
    by_tag = defaultdict(list)
    ambiguous_headers = set()
    outputs = []
    refused = []
    for key, raws in positions.items():
        if not raws:
            continue
        if not all(valid(raw) for raw in raws):
            raise ValueError("assembly requires checksum-passing inputs")
        options = list(dict.fromkeys(raws))
        if len({b[6:13] for b in options}) != 1:
            ambiguous_headers.update(b[6:12] for b in options)
            refused.append({"positions": [key], "reason": "conflicting strip identity or order"})
            continue
        by_tag[options[0][6:12]].append((key, options))

    def emit(pieces):
        ordered = sorted(pieces, key=lambda item: item[1][0][12] & 127)
        keys = [k for k, _ in ordered]
        conflicts = [k for k, options in ordered if len(options) > 1]
        if conflicts and (not catalog or len(conflicts) > 2):
            refused.append(
                {"positions": keys, "reason": "conflicting reads", "conflicts": conflicts}
            )
            return
        matches = []
        for blocks in product(*(options for _, options in ordered)):
            try:
                os_type, files = split(blocks)
            except (ValueError, IndexError) as error:
                if not conflicts:
                    refused.append({"positions": keys, "reason": str(error)})
                continue
            bundle = []
            for f in files:
                try:
                    row = describe(os_type, f, keys)
                except ValueError as error:
                    if not conflicts:
                        refused.append({"positions": keys, "name": f.name, "reason": str(error)})
                    continue
                if catalog is not None:
                    row["catalog_match"] = row["sha256"] in catalog
                if conflicts:
                    if not row["catalog_match"]:
                        continue
                    row["status"] = "conflicting reads, catalog match only"
                    row["conflicts"] = conflicts
                    row["selected_strips"] = [digest(b) for b in blocks]
                bundle.append((row, f.data))
            if not conflicts:
                outputs.extend(bundle)
            elif len(bundle) == len(files):
                matches.append(bundle)
        if conflicts:
            if len(matches) == 1:
                outputs.extend(matches[0])
            else:
                refused.append(
                    {
                        "positions": keys,
                        "reason": "no unique catalog match",
                        "conflicts": conflicts,
                    }
                )

    for tag, items in by_tag.items():
        if tag in ambiguous_headers:
            refused.append(
                {
                    "positions": [k for k, _ in items],
                    "reason": "identifier in a conflicting header",
                }
            )
            continue
        pages = defaultdict(list)
        for key, options in items:
            pages[int(key.split("-")[0])].append((key, options))
        numbers = sorted(pages)
        seq = [options[0][12] & 127 for _, options in items]
        if len(pages) == 1 or (
            numbers[-1] - numbers[0] + 1 == len(numbers)
            and sorted(seq) == list(range(1, len(items) + 1))
        ):
            emit(items)
        else:
            for page in numbers:
                emit(pages[page])
    return outputs, refused
