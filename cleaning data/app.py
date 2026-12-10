from pathlib import Path
import pandas as pd
import plotly.express as px
import streamlit as st

st.set_page_config(
    page_title="Dasbor Bisnis & Keuangan — Batik Gupala",
    page_icon="🧵",
    layout="wide",
)

BASE_DIR = Path(__file__).resolve().parent
CLEAN_CSV = BASE_DIR / "data_clean" / "transaksi_gabungan_clean.csv"


@st.cache_data
def load_clean_data(path: Path) -> pd.DataFrame:
    if not path.exists():
        return pd.DataFrame()
    df = pd.read_csv(path, dtype={"order_id_clean": str})
    if "tanggal_order" in df.columns:
        df["tanggal_order"] = pd.to_datetime(df["tanggal_order"], errors="coerce")
    for col in [
        "nilai_order",
        "total_pendapatan",
        "subtotal_sebelum_diskon",
        "diskon_penjual",
        "total_biaya",
        "qty",
    ]:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0.0)
    for col in ["status_dana", "nama_produk", "provinsi", "sumber_pesanan", "sumber_file"]:
        if col in df.columns:
            df[col] = df[col].fillna("Tidak Tercatat").astype(str)
    return df


def format_rp(nilai: float) -> str:
    return f"Rp {nilai:,.0f}".replace(",", ".")


st.title("Dasbor Bisnis & Keuangan — Batik Gupala")
df = load_clean_data(CLEAN_CSV)

with st.sidebar:
    st.header("Pembaruan & Filter Data")
    uploaded = st.file_uploader("Unggah File CSV / Excel Baru", type=["csv", "xlsx"])

    if uploaded is not None:
        if uploaded.name.endswith(".csv"):
            df = pd.read_csv(uploaded, dtype={"order_id_clean": str})
        else:
            df = pd.read_excel(uploaded, dtype={"order_id_clean": str})
        if "tanggal_order" in df.columns:
            df["tanggal_order"] = pd.to_datetime(df["tanggal_order"], errors="coerce")

    if df.empty:
        st.warning("Data bersih belum ditemukan. Jalankan `wrangling.py` terlebih dahulu.")
        st.stop()

    valid_dates = df["tanggal_order"].dropna() if "tanggal_order" in df.columns else pd.Series(dtype="datetime64[ns]")
    if not valid_dates.empty:
        min_d = valid_dates.min().date()
        max_d = valid_dates.max().date()
        date_range = st.date_input("Rentang Tanggal", value=(min_d, max_d), min_value=min_d, max_value=max_d)
    else:
        date_range = None

    status_options = sorted(df["status_dana"].unique().tolist()) if "status_dana" in df.columns else []
    selected_status = st.multiselect("Status Dana", options=status_options, default=status_options)

filtered = df.copy()
if date_range and len(date_range) == 2 and "tanggal_order" in filtered.columns:
    start_d, end_d = date_range
    mask_dt = filtered["tanggal_order"].isna() | (
        (filtered["tanggal_order"].dt.date >= start_d) & (filtered["tanggal_order"].dt.date <= end_d)
    )
    filtered = filtered[mask_dt]
if selected_status and "status_dana" in filtered.columns:
    filtered = filtered[filtered["status_dana"].isin(selected_status)]

# --- KPI ---
jumlah_baris = len(filtered)
total_produk = int(round(filtered["qty"].sum())) if "qty" in filtered.columns else 0
total_nilai_order = filtered["nilai_order"].sum() if "nilai_order" in filtered.columns else 0.0
total_pendapatan = filtered["total_pendapatan"].sum() if "total_pendapatan" in filtered.columns else 0.0

k1, k2, k3, k4 = st.columns(4)
k1.metric("Jumlah Baris Pesanan", f"{jumlah_baris:,}".replace(",", "."))
k2.metric("Total Produk Terjual", f"{total_produk:,}".replace(",", "."))
k3.metric("Total Nilai Order", format_rp(total_nilai_order))
k4.metric("Total Pendapatan Bersih", format_rp(total_pendapatan))

st.divider()

# --- BARIS 1 ---
col_left, col_right = st.columns(2)

with col_left:
    st.subheader("Tren Nilai Order Harian")
    if "tanggal_order" in filtered.columns and filtered["tanggal_order"].notna().any():
        harian = (
            filtered.dropna(subset=["tanggal_order"])
            .assign(tanggal=lambda x: x["tanggal_order"].dt.date)
            .groupby("tanggal", as_index=False)["nilai_order"]
            .sum()
            .sort_values("tanggal")
        )
        fig_tren = px.line(
            harian,
            x="tanggal",
            y="nilai_order",
            markers=True,
            labels={"tanggal": "Tanggal", "nilai_order": "Nilai Order (Rp)"},
        )
        st.plotly_chart(fig_tren, width="stretch")
    else:
        st.info("Data tanggal order belum tersedia.")

with col_right:
    st.subheader("Top 10 Produk Terlaris")
    if "nama_produk" in filtered.columns and "qty" in filtered.columns:
        top_prod = (
            filtered.groupby("nama_produk", as_index=False)["qty"]
            .sum()
            .sort_values("qty", ascending=False)
            .head(10)
        )
        if not top_prod.empty:
            fig_prod = px.bar(
                top_prod.sort_values("qty", ascending=True),
                x="qty",
                y="nama_produk",
                orientation="h",
                labels={"qty": "Jumlah Terjual", "nama_produk": "Produk"},
            )
            st.plotly_chart(fig_prod, width="stretch")
        else:
            st.info("Data produk kosong pada filter saat ini.")
    else:
        st.info("Kolom produk tidak tersedia.")

# --- BARIS 2 ---
col_left2, col_right2 = st.columns(2)

with col_left2:
    st.subheader("Status Settlement Dana")
    if "status_dana" in filtered.columns and not filtered.empty:
        st_df = filtered.groupby("status_dana", as_index=False).size().rename(columns={"size": "jumlah"})
        fig_donut = px.pie(st_df, names="status_dana", values="jumlah", hole=0.45)
        st.plotly_chart(fig_donut, width="stretch")
    else:
        st.info("Data status dana belum tersedia.")

with col_right2:
    st.subheader("Top 10 Sumber Pesanan")
    if "sumber_pesanan" in filtered.columns and "total_pendapatan" in filtered.columns:
        src_df = (
            filtered.groupby("sumber_pesanan", as_index=False)["total_pendapatan"]
            .sum()
            .sort_values("total_pendapatan", ascending=False)
            .head(10)
        )
        if not src_df.empty:
            fig_src = px.bar(
                src_df.sort_values("total_pendapatan", ascending=True),
                x="total_pendapatan",
                y="sumber_pesanan",
                orientation="h",
                labels={"total_pendapatan": "Total Pendapatan (Rp)", "sumber_pesanan": "Sumber Pesanan"},
            )
            st.plotly_chart(fig_src, width="stretch")
        else:
            st.info("Data sumber pesanan kosong pada filter saat ini.")
    else:
        st.info("Kolom sumber pesanan tidak tersedia.")

st.divider()
st.subheader("Tabel Data Bersih")
st.dataframe(filtered, width="stretch", hide_index=True)