import { ProductForm } from "@/components/admin/ProductForm";
import { PageHeaderStatic } from "@/components/admin/static";

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (<><PageHeaderStatic title="تعديل المنتج" back="/admin/products" /><ProductForm id={Number(id)} /></>);
}
