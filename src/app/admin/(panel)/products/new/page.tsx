import { ProductForm } from "@/components/admin/ProductForm";
import { PageHeaderStatic } from "@/components/admin/static";

export default function NewProduct() {
  return (<><PageHeaderStatic title="منتج جديد" back="/admin/products" /><ProductForm /></>);
}
