interface NoticeItem {
  id: number;
  title: string;
  body: string;
}

let nextId = 1;

Component({
  data: {
    notices: [] as NoticeItem[],
  },
  methods: {
    push(title: string, body: string): void {
      const id = nextId++;
      const notices = this.data.notices.concat([{ id: id, title: title, body: body }]);
      this.setData({ notices: notices });
      setTimeout(() => {
        this.remove(id);
      }, 6500);
    },
    remove(id: number): void {
      this.setData({
        notices: this.data.notices.filter((item) => item.id !== id),
      });
    },
    onTap(event: WechatMiniprogram.TouchEvent): void {
      const id = Number(event.currentTarget.dataset.id);
      if (!isNaN(id)) {
        this.remove(id);
      }
    },
  },
});
