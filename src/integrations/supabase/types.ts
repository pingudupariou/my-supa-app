export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      b2b_client_categories: {
        Row: {
          color: string | null
          created_at: string
          id: string
          name: string
          sort_order: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          id?: string
          name: string
          sort_order?: number | null
          user_id: string
        }
        Update: {
          color?: string | null
          created_at?: string
          id?: string
          name?: string
          sort_order?: number | null
          user_id?: string
        }
        Relationships: []
      }
      b2b_client_custom_values: {
        Row: {
          client_id: string
          column_id: string
          created_at: string
          id: string
          updated_at: string
          value: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          column_id: string
          created_at?: string
          id?: string
          updated_at?: string
          value?: string | null
        }
        Update: {
          client_id?: string
          column_id?: string
          created_at?: string
          id?: string
          updated_at?: string
          value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "b2b_client_custom_values_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "b2b_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_client_custom_values_column_id_fkey"
            columns: ["column_id"]
            isOneToOne: false
            referencedRelation: "b2b_custom_columns"
            referencedColumns: ["id"]
          },
        ]
      }
      b2b_client_projections: {
        Row: {
          client_id: string
          created_at: string
          id: string
          notes: string | null
          projected_revenue: number | null
          user_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          notes?: string | null
          projected_revenue?: number | null
          user_id: string
          year: number
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          projected_revenue?: number | null
          user_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "b2b_client_projections_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "b2b_clients"
            referencedColumns: ["id"]
          },
        ]
      }
      b2b_clients: {
        Row: {
          account_manager: string | null
          category_id: string | null
          client_type: string | null
          company_name: string
          contact_email: string | null
          contact_phone: string | null
          contacts: NonNullable<Json>
          contract_exclusivity: boolean | null
          contract_sign_date: string | null
          country: string | null
          created_at: string
          deleted_at: string | null
          delivery_fee_rule: string | null
          delivery_method: string | null
          eer_date: number | null
          erplain_customer_id: string | null
          geographic_zone: string | null
          id: string
          is_active: boolean
          last_purchase_date: number | null
          moq: string | null
          notes: string | null
          payment_terms: string | null
          pricing_rule: string | null
          sales_channel: string
          specific_advantages: string | null
          termination_notice: string | null
          transport_rules: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_manager?: string | null
          category_id?: string | null
          client_type?: string | null
          company_name: string
          contact_email?: string | null
          contact_phone?: string | null
          contacts?: NonNullable<Json>
          contract_exclusivity?: boolean | null
          contract_sign_date?: string | null
          country?: string | null
          created_at?: string
          deleted_at?: string | null
          delivery_fee_rule?: string | null
          delivery_method?: string | null
          eer_date?: number | null
          erplain_customer_id?: string | null
          geographic_zone?: string | null
          id?: string
          is_active?: boolean
          last_purchase_date?: number | null
          moq?: string | null
          notes?: string | null
          payment_terms?: string | null
          pricing_rule?: string | null
          sales_channel?: string
          specific_advantages?: string | null
          termination_notice?: string | null
          transport_rules?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_manager?: string | null
          category_id?: string | null
          client_type?: string | null
          company_name?: string
          contact_email?: string | null
          contact_phone?: string | null
          contacts?: NonNullable<Json>
          contract_exclusivity?: boolean | null
          contract_sign_date?: string | null
          country?: string | null
          created_at?: string
          deleted_at?: string | null
          delivery_fee_rule?: string | null
          delivery_method?: string | null
          eer_date?: number | null
          erplain_customer_id?: string | null
          geographic_zone?: string | null
          id?: string
          is_active?: boolean
          last_purchase_date?: number | null
          moq?: string | null
          notes?: string | null
          payment_terms?: string | null
          pricing_rule?: string | null
          sales_channel?: string
          specific_advantages?: string | null
          termination_notice?: string | null
          transport_rules?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "b2b_clients_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "b2b_client_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_clients_erplain_customer_id_fkey"
            columns: ["erplain_customer_id"]
            isOneToOne: false
            referencedRelation: "erplain_sales_customers"
            referencedColumns: ["customer_id"]
          },
        ]
      }
      b2b_column_permissions: {
        Row: {
          column_key: string
          id: string
          is_editable_by_others: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          column_key: string
          id?: string
          is_editable_by_others?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          column_key?: string
          id?: string
          is_editable_by_others?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      b2b_custom_columns: {
        Row: {
          column_type: string
          created_at: string
          id: string
          name: string
          options: NonNullable<Json>
          sort_order: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          column_type: string
          created_at?: string
          id?: string
          name: string
          options?: NonNullable<Json>
          sort_order?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          column_type?: string
          created_at?: string
          id?: string
          name?: string
          options?: NonNullable<Json>
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      b2b_delivery_fee_tiers: {
        Row: {
          created_at: string
          fee_amount: number
          id: string
          label: string
          max_pieces: number | null
          min_pieces: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fee_amount?: number
          id?: string
          label: string
          max_pieces?: number | null
          min_pieces?: number | null
          user_id: string
        }
        Update: {
          created_at?: string
          fee_amount?: number
          id?: string
          label?: string
          max_pieces?: number | null
          min_pieces?: number | null
          user_id?: string
        }
        Relationships: []
      }
      b2b_delivery_methods: {
        Row: {
          created_at: string
          description: string | null
          id: string
          label: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          label: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          label?: string
          user_id?: string
        }
        Relationships: []
      }
      b2b_payment_terms_options: {
        Row: {
          created_at: string
          description: string | null
          id: string
          label: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          label: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          label?: string
          user_id?: string
        }
        Relationships: []
      }
      category_mapping: {
        Row: {
          created_at: string
          official_category: string
          original_name: string
          subcategory: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          official_category: string
          original_name: string
          subcategory?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          official_category?: string
          original_name?: string
          subcategory?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          mentions: string[] | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          mentions?: string[] | null
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          mentions?: string[] | null
          user_id?: string
        }
        Relationships: []
      }
      chat_profiles: {
        Row: {
          created_at: string
          id: string
          pseudo: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          pseudo?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          pseudo?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      costflow_bom: {
        Row: {
          created_at: string
          id: string
          product_id: string
          quantity: number
          reference_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          quantity?: number
          reference_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          quantity?: number
          reference_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "costflow_bom_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "costflow_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "costflow_bom_reference_id_fkey"
            columns: ["reference_id"]
            isOneToOne: false
            referencedRelation: "costflow_references"
            referencedColumns: ["id"]
          },
        ]
      }
      costflow_colors: {
        Row: {
          code: string
          created_at: string
          hex: string | null
          id: string
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          hex?: string | null
          id?: string
          name: string
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          hex?: string | null
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      costflow_cost_methods: {
        Row: {
          cost_formula: string | null
          cost_read_at: string | null
          cost_status: string | null
          created_at: string
          method: string
          set_by: string | null
          source: string
          unit_cost: number | null
          updated_at: string
          variant_id: string
          variant_label: string | null
        }
        ComputedFields: never
        Insert: {
          cost_formula?: string | null
          cost_read_at?: string | null
          cost_status?: string | null
          created_at?: string
          method: string
          set_by?: string | null
          source: string
          unit_cost?: number | null
          updated_at?: string
          variant_id: string
          variant_label?: string | null
        }
        Update: {
          cost_formula?: string | null
          cost_read_at?: string | null
          cost_status?: string | null
          created_at?: string
          method?: string
          set_by?: string | null
          source?: string
          unit_cost?: number | null
          updated_at?: string
          variant_id?: string
          variant_label?: string | null
        }
        Relationships: []
      }
      costflow_meeting_tasks: {
        Row: {
          created_at: string
          description: string
          id: string
          is_completed: boolean
          meeting_id: string
          sort_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          is_completed?: boolean
          meeting_id: string
          sort_order?: number
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          is_completed?: boolean
          meeting_id?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "costflow_meeting_tasks_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "costflow_meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      costflow_meetings: {
        Row: {
          content: string
          created_at: string
          id: string
          meeting_date: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          created_at?: string
          id?: string
          meeting_date?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          meeting_date?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      costflow_planning_blocks: {
        Row: {
          color_id: string | null
          created_at: string
          duration: number
          id: string
          label: string
          row_id: string
          start_month: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color_id?: string | null
          created_at?: string
          duration?: number
          id?: string
          label?: string
          row_id: string
          start_month?: number
          user_id: string
        }
        Update: {
          color_id?: string | null
          created_at?: string
          duration?: number
          id?: string
          label?: string
          row_id?: string
          start_month?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "costflow_planning_blocks_color_id_fkey"
            columns: ["color_id"]
            isOneToOne: false
            referencedRelation: "costflow_planning_colors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "costflow_planning_blocks_row_id_fkey"
            columns: ["row_id"]
            isOneToOne: false
            referencedRelation: "costflow_planning_rows"
            referencedColumns: ["id"]
          },
        ]
      }
      costflow_planning_colors: {
        Row: {
          color: string
          created_at: string
          id: string
          name: string
          sort_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          user_id: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: []
      }
      costflow_planning_notes: {
        Row: {
          block_id: string
          content: string
          created_at: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          block_id: string
          content?: string
          created_at?: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          block_id?: string
          content?: string
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "costflow_planning_notes_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "costflow_planning_blocks"
            referencedColumns: ["id"]
          },
        ]
      }
      costflow_planning_rows: {
        Row: {
          created_at: string
          id: string
          label: string
          sort_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label: string
          sort_order?: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: []
      }
      costflow_product_categories: {
        Row: {
          color: string | null
          created_at: string
          description: string | null
          id: string
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name: string
          user_id: string
        }
        Update: {
          color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      costflow_product_channels: {
        Row: {
          created_at: string
          id: string
          product_id: string
          sales_rule_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          sales_rule_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          sales_rule_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "costflow_product_channels_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "costflow_products"
            referencedColumns: ["id"]
          },
        ]
      }
      costflow_products: {
        Row: {
          category_id: string | null
          coefficient: number | null
          color_id: string | null
          comments: string | null
          cost_mode: string
          created_at: string
          default_volume: number | null
          deleted_at: string | null
          family: string | null
          id: string
          main_supplier: string | null
          manual_unit_cost: number | null
          name: string
          parent_product_id: string | null
          price_ttc: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          coefficient?: number | null
          color_id?: string | null
          comments?: string | null
          cost_mode?: string
          created_at?: string
          default_volume?: number | null
          deleted_at?: string | null
          family?: string | null
          id?: string
          main_supplier?: string | null
          manual_unit_cost?: number | null
          name: string
          parent_product_id?: string | null
          price_ttc?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          category_id?: string | null
          coefficient?: number | null
          color_id?: string | null
          comments?: string | null
          cost_mode?: string
          created_at?: string
          default_volume?: number | null
          deleted_at?: string | null
          family?: string | null
          id?: string
          main_supplier?: string | null
          manual_unit_cost?: number | null
          name?: string
          parent_product_id?: string | null
          price_ttc?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "costflow_products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "costflow_product_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "costflow_products_color_id_fkey"
            columns: ["color_id"]
            isOneToOne: false
            referencedRelation: "costflow_colors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "costflow_products_parent_product_id_fkey"
            columns: ["parent_product_id"]
            isOneToOne: false
            referencedRelation: "costflow_products"
            referencedColumns: ["id"]
          },
        ]
      }
      costflow_reference_files: {
        Row: {
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          reference_id: string
          uploaded_at: string
          user_id: string
          version: number | null
        }
        ComputedFields: never
        Insert: {
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          reference_id: string
          uploaded_at?: string
          user_id: string
          version?: number | null
        }
        Update: {
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          reference_id?: string
          uploaded_at?: string
          user_id?: string
          version?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "costflow_reference_files_reference_id_fkey"
            columns: ["reference_id"]
            isOneToOne: false
            referencedRelation: "costflow_references"
            referencedColumns: ["id"]
          },
        ]
      }
      costflow_references: {
        Row: {
          category: string | null
          code: string
          color_id: string | null
          comments: string | null
          created_at: string
          currency: string | null
          deleted_at: string | null
          id: string
          name: string
          parent_reference_id: string | null
          price_vol_100: number | null
          price_vol_1000: number | null
          price_vol_10000: number | null
          price_vol_200: number | null
          price_vol_2000: number | null
          price_vol_50: number | null
          price_vol_500: number | null
          price_vol_5000: number | null
          revision: string | null
          supplier: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          code: string
          color_id?: string | null
          comments?: string | null
          created_at?: string
          currency?: string | null
          deleted_at?: string | null
          id?: string
          name: string
          parent_reference_id?: string | null
          price_vol_100?: number | null
          price_vol_1000?: number | null
          price_vol_10000?: number | null
          price_vol_200?: number | null
          price_vol_2000?: number | null
          price_vol_50?: number | null
          price_vol_500?: number | null
          price_vol_5000?: number | null
          revision?: string | null
          supplier?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string | null
          code?: string
          color_id?: string | null
          comments?: string | null
          created_at?: string
          currency?: string | null
          deleted_at?: string | null
          id?: string
          name?: string
          parent_reference_id?: string | null
          price_vol_100?: number | null
          price_vol_1000?: number | null
          price_vol_10000?: number | null
          price_vol_200?: number | null
          price_vol_2000?: number | null
          price_vol_50?: number | null
          price_vol_500?: number | null
          price_vol_5000?: number | null
          revision?: string | null
          supplier?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "costflow_references_color_id_fkey"
            columns: ["color_id"]
            isOneToOne: false
            referencedRelation: "costflow_colors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "costflow_references_parent_reference_id_fkey"
            columns: ["parent_reference_id"]
            isOneToOne: false
            referencedRelation: "costflow_references"
            referencedColumns: ["id"]
          },
        ]
      }
      costflow_stock: {
        Row: {
          available_quantity: number | null
          created_at: string
          id: string
          incoming_quantity: number | null
          item_id: string
          item_type: string
          last_updated_at: string
          location: string | null
          notes: string | null
          quantity: number
          reorder_point: number | null
          reserved_quantity: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          available_quantity?: number | null
          created_at?: string
          id?: string
          incoming_quantity?: number | null
          item_id: string
          item_type: string
          last_updated_at?: string
          location?: string | null
          notes?: string | null
          quantity?: number
          reorder_point?: number | null
          reserved_quantity?: number | null
          user_id: string
        }
        Update: {
          available_quantity?: number | null
          created_at?: string
          id?: string
          incoming_quantity?: number | null
          item_id?: string
          item_type?: string
          last_updated_at?: string
          location?: string | null
          notes?: string | null
          quantity?: number
          reorder_point?: number | null
          reserved_quantity?: number | null
          user_id?: string
        }
        Relationships: []
      }
      costflow_stock_imports: {
        Row: {
          file_name: string
          id: string
          imported_at: string
          matched_count: number
          partial_count: number
          unmatched_count: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          file_name: string
          id?: string
          imported_at?: string
          matched_count?: number
          partial_count?: number
          unmatched_count?: number
          user_id: string
        }
        Update: {
          file_name?: string
          id?: string
          imported_at?: string
          matched_count?: number
          partial_count?: number
          unmatched_count?: number
          user_id?: string
        }
        Relationships: []
      }
      costflow_suppliers: {
        Row: {
          comments: string | null
          contact_name: string | null
          country: string | null
          created_at: string
          email: string | null
          id: string
          name: string
          phone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comments?: string | null
          contact_name?: string | null
          country?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name: string
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          comments?: string | null
          contact_name?: string | null
          country?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      crm_business_entities: {
        Row: {
          color: string | null
          created_at: string
          description: string | null
          id: string
          is_default: boolean
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_default?: boolean
          name: string
          user_id: string
        }
        Update: {
          color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_default?: boolean
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      crm_entity_clients: {
        Row: {
          business_entity_id: string
          client_id: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business_entity_id: string
          client_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          business_entity_id?: string
          client_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_entity_clients_business_entity_id_fkey"
            columns: ["business_entity_id"]
            isOneToOne: false
            referencedRelation: "crm_business_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_entity_clients_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "b2b_clients"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_meetings: {
        Row: {
          action_items: string | null
          business_entity_id: string | null
          created_at: string
          customer_id: string
          deleted_at: string | null
          duration_minutes: number | null
          id: string
          location: string | null
          meeting_date: string
          notes: string | null
          participants: string | null
          responsible: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_items?: string | null
          business_entity_id?: string | null
          created_at?: string
          customer_id: string
          deleted_at?: string | null
          duration_minutes?: number | null
          id?: string
          location?: string | null
          meeting_date?: string
          notes?: string | null
          participants?: string | null
          responsible?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          action_items?: string | null
          business_entity_id?: string | null
          created_at?: string
          customer_id?: string
          deleted_at?: string | null
          duration_minutes?: number | null
          id?: string
          location?: string | null
          meeting_date?: string
          notes?: string | null
          participants?: string | null
          responsible?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_meetings_business_entity_id_fkey"
            columns: ["business_entity_id"]
            isOneToOne: false
            referencedRelation: "crm_business_entities"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_reminders: {
        Row: {
          assigned_to: string | null
          business_entity_id: string | null
          completed_at: string | null
          created_at: string
          customer_id: string
          description: string | null
          due_date: string
          id: string
          is_completed: boolean
          priority: string
          reminder_type: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          business_entity_id?: string | null
          completed_at?: string | null
          created_at?: string
          customer_id: string
          description?: string | null
          due_date?: string
          id?: string
          is_completed?: boolean
          priority?: string
          reminder_type?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          assigned_to?: string | null
          business_entity_id?: string | null
          completed_at?: string | null
          created_at?: string
          customer_id?: string
          description?: string | null
          due_date?: string
          id?: string
          is_completed?: boolean
          priority?: string
          reminder_type?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_reminders_business_entity_id_fkey"
            columns: ["business_entity_id"]
            isOneToOne: false
            referencedRelation: "crm_business_entities"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_channel_labels: {
        Row: {
          code: string
          label: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          label: string
          updated_at?: string
        }
        Update: {
          code?: string
          label?: string
          updated_at?: string
        }
        Relationships: []
      }
      customer_interactions: {
        Row: {
          business_entity_id: string | null
          content: string | null
          created_at: string
          customer_id: string
          id: string
          interaction_date: string
          interaction_type: string
          subject: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business_entity_id?: string | null
          content?: string | null
          created_at?: string
          customer_id: string
          id?: string
          interaction_date?: string
          interaction_type?: string
          subject?: string
          user_id: string
        }
        Update: {
          business_entity_id?: string | null
          content?: string | null
          created_at?: string
          customer_id?: string
          id?: string
          interaction_date?: string
          interaction_type?: string
          subject?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_interactions_business_entity_id_fkey"
            columns: ["business_entity_id"]
            isOneToOne: false
            referencedRelation: "crm_business_entities"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_opportunities: {
        Row: {
          contact_name: string | null
          created_at: string
          customer_id: string
          estimated_amount: number | null
          expected_close_date: string | null
          id: string
          next_action: string | null
          next_action_date: string | null
          priority: string | null
          probability: number | null
          responsible: string | null
          sort_order: number | null
          stage: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          contact_name?: string | null
          created_at?: string
          customer_id: string
          estimated_amount?: number | null
          expected_close_date?: string | null
          id?: string
          next_action?: string | null
          next_action_date?: string | null
          priority?: string | null
          probability?: number | null
          responsible?: string | null
          sort_order?: number | null
          stage?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          contact_name?: string | null
          created_at?: string
          customer_id?: string
          estimated_amount?: number | null
          expected_close_date?: string | null
          id?: string
          next_action?: string | null
          next_action_date?: string | null
          priority?: string | null
          probability?: number | null
          responsible?: string | null
          sort_order?: number | null
          stage?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      customer_orders: {
        Row: {
          created_at: string
          customer_id: string
          expected_delivery_date: string | null
          id: string
          notes: string | null
          order_date: string
          order_reference: string
          product_category: string | null
          status: string
          total_amount: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          expected_delivery_date?: string | null
          id?: string
          notes?: string | null
          order_date?: string
          order_reference: string
          product_category?: string | null
          status?: string
          total_amount?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          expected_delivery_date?: string | null
          id?: string
          notes?: string | null
          order_date?: string
          order_reference?: string
          product_category?: string | null
          status?: string
          total_amount?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      customers: {
        Row: {
          address: string | null
          city: string | null
          company_name: string
          contact_name: string | null
          country: string | null
          created_at: string
          email: string | null
          id: string
          last_interaction_date: string | null
          latitude: number | null
          longitude: number | null
          next_action: string | null
          next_action_date: string | null
          notes: string | null
          phone: string | null
          postal_code: string | null
          pricing_tier: string
          priority: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          company_name: string
          contact_name?: string | null
          country?: string | null
          created_at?: string
          email?: string | null
          id?: string
          last_interaction_date?: string | null
          latitude?: number | null
          longitude?: number | null
          next_action?: string | null
          next_action_date?: string | null
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          pricing_tier?: string
          priority?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          address?: string | null
          city?: string | null
          company_name?: string
          contact_name?: string | null
          country?: string | null
          created_at?: string
          email?: string | null
          id?: string
          last_interaction_date?: string | null
          latitude?: number | null
          longitude?: number | null
          next_action?: string | null
          next_action_date?: string | null
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          pricing_tier?: string
          priority?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      erplain_boms: {
        Row: {
          active: boolean | null
          components: NonNullable<Json>
          id: number
          is_default: boolean | null
          label: string | null
          manufacturing_routing_id: number | null
          run_id: string | null
          sku: string | null
          synced_at: string
          variant_id: number | null
          variant_label: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          components?: NonNullable<Json>
          id: number
          is_default?: boolean | null
          label?: string | null
          manufacturing_routing_id?: number | null
          run_id?: string | null
          sku?: string | null
          synced_at?: string
          variant_id?: number | null
          variant_label?: string | null
        }
        Update: {
          active?: boolean | null
          components?: NonNullable<Json>
          id?: number
          is_default?: boolean | null
          label?: string | null
          manufacturing_routing_id?: number | null
          run_id?: string | null
          sku?: string | null
          synced_at?: string
          variant_id?: number | null
          variant_label?: string | null
        }
        Relationships: []
      }
      erplain_manufacturing_orders: {
        Row: {
          actually_produced: number | null
          bill_of_material_id: number | null
          due_at: string | null
          id: number
          label: string | null
          lines: NonNullable<Json>
          location_id: number | null
          location_label: string | null
          manufacturing_routing_id: number | null
          operation_type: string | null
          order_line_item_ids: number[]
          quantity: number | null
          remaining_to_produce: number | null
          run_id: string | null
          sku: string | null
          status: string | null
          synced_at: string
          variant_id: number | null
          variant_label: string | null
        }
        ComputedFields: never
        Insert: {
          actually_produced?: number | null
          bill_of_material_id?: number | null
          due_at?: string | null
          id: number
          label?: string | null
          lines?: NonNullable<Json>
          location_id?: number | null
          location_label?: string | null
          manufacturing_routing_id?: number | null
          operation_type?: string | null
          order_line_item_ids?: number[]
          quantity?: number | null
          remaining_to_produce?: number | null
          run_id?: string | null
          sku?: string | null
          status?: string | null
          synced_at?: string
          variant_id?: number | null
          variant_label?: string | null
        }
        Update: {
          actually_produced?: number | null
          bill_of_material_id?: number | null
          due_at?: string | null
          id?: number
          label?: string | null
          lines?: NonNullable<Json>
          location_id?: number | null
          location_label?: string | null
          manufacturing_routing_id?: number | null
          operation_type?: string | null
          order_line_item_ids?: number[]
          quantity?: number | null
          remaining_to_produce?: number | null
          run_id?: string | null
          sku?: string | null
          status?: string | null
          synced_at?: string
          variant_id?: number | null
          variant_label?: string | null
        }
        Relationships: []
      }
      erplain_mo_settings: {
        Row: {
          id: number
          reference_prefix: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: number
          reference_prefix?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: number
          reference_prefix?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      erplain_mo_submissions: {
        Row: {
          app_reference: string | null
          checks: Json | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          erplain_mo_id: number | null
          erplain_snapshot: Json | null
          erplain_status: string | null
          erplain_synced_at: string | null
          error: string | null
          id: string
          idempotency_key: string
          location_id: number | null
          order_line_item_ids: number[]
          payload: NonNullable<Json>
          quantity: number
          reference_number: number | null
          status: string
          steps: NonNullable<Json>
          updated_at: string
          variant_id: number
        }
        ComputedFields: never
        Insert: {
          app_reference?: string | null
          checks?: Json | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          erplain_mo_id?: number | null
          erplain_snapshot?: Json | null
          erplain_status?: string | null
          erplain_synced_at?: string | null
          error?: string | null
          id?: string
          idempotency_key: string
          location_id?: number | null
          order_line_item_ids?: number[]
          payload: NonNullable<Json>
          quantity: number
          reference_number?: number | null
          status?: string
          steps?: NonNullable<Json>
          updated_at?: string
          variant_id: number
        }
        Update: {
          app_reference?: string | null
          checks?: Json | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          erplain_mo_id?: number | null
          erplain_snapshot?: Json | null
          erplain_status?: string | null
          erplain_synced_at?: string | null
          error?: string | null
          id?: string
          idempotency_key?: string
          location_id?: number | null
          order_line_item_ids?: number[]
          payload?: NonNullable<Json>
          quantity?: number
          reference_number?: number | null
          status?: string
          steps?: NonNullable<Json>
          updated_at?: string
          variant_id?: number
        }
        Relationships: []
      }
      erplain_order_lines: {
        Row: {
          committed_quantity: number | null
          customer_name: string | null
          delivered_quantity: number | null
          delivery_status: string | null
          kit_line_item_id: string | null
          line_id: number
          line_shipping_at: string | null
          line_type: string | null
          location_id: number | null
          location_label: string | null
          order_created_at: string | null
          order_dated_at: string | null
          order_id: number
          order_label: string | null
          order_shipping_at: string | null
          order_status: string | null
          parent_id: number | null
          quantity: number | null
          reserved_quantity: number | null
          run_id: string | null
          shipped_quantity: number | null
          shipping_status: string | null
          sku: string | null
          stock_allocation_status: string | null
          synced_at: string
          variant_id: number | null
          variant_label: string | null
          variant_type: string | null
        }
        ComputedFields: never
        Insert: {
          committed_quantity?: number | null
          customer_name?: string | null
          delivered_quantity?: number | null
          delivery_status?: string | null
          kit_line_item_id?: string | null
          line_id: number
          line_shipping_at?: string | null
          line_type?: string | null
          location_id?: number | null
          location_label?: string | null
          order_created_at?: string | null
          order_dated_at?: string | null
          order_id: number
          order_label?: string | null
          order_shipping_at?: string | null
          order_status?: string | null
          parent_id?: number | null
          quantity?: number | null
          reserved_quantity?: number | null
          run_id?: string | null
          shipped_quantity?: number | null
          shipping_status?: string | null
          sku?: string | null
          stock_allocation_status?: string | null
          synced_at?: string
          variant_id?: number | null
          variant_label?: string | null
          variant_type?: string | null
        }
        Update: {
          committed_quantity?: number | null
          customer_name?: string | null
          delivered_quantity?: number | null
          delivery_status?: string | null
          kit_line_item_id?: string | null
          line_id?: number
          line_shipping_at?: string | null
          line_type?: string | null
          location_id?: number | null
          location_label?: string | null
          order_created_at?: string | null
          order_dated_at?: string | null
          order_id?: number
          order_label?: string | null
          order_shipping_at?: string | null
          order_status?: string | null
          parent_id?: number | null
          quantity?: number | null
          reserved_quantity?: number | null
          run_id?: string | null
          shipped_quantity?: number | null
          shipping_status?: string | null
          sku?: string | null
          stock_allocation_status?: string | null
          synced_at?: string
          variant_id?: number | null
          variant_label?: string | null
          variant_type?: string | null
        }
        Relationships: []
      }
      erplain_routings: {
        Row: {
          active: boolean | null
          id: number
          label: string | null
          run_id: string | null
          steps: NonNullable<Json>
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          id: number
          label?: string | null
          run_id?: string | null
          steps?: NonNullable<Json>
          synced_at?: string
        }
        Update: {
          active?: boolean | null
          id?: number
          label?: string | null
          run_id?: string | null
          steps?: NonNullable<Json>
          synced_at?: string
        }
        Relationships: []
      }
      erplain_sales_customers: {
        Row: {
          channel: string
          channel_source: string | null
          commercial_country: string | null
          created_at: string
          customer_id: string
          customer_name: string | null
          price_tier: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          channel?: string
          channel_source?: string | null
          commercial_country?: string | null
          created_at?: string
          customer_id: string
          customer_name?: string | null
          price_tier?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          channel?: string
          channel_source?: string | null
          commercial_country?: string | null
          created_at?: string
          customer_id?: string
          customer_name?: string | null
          price_tier?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      erplain_sales_documents: {
        Row: {
          billing_country: string | null
          counted: boolean
          currency: string | null
          currency_read_at: string | null
          customer_id: string | null
          customer_name: string | null
          dated_at: string | null
          doc_type: string
          erplain_id: number
          exchange_rate: number | null
          excluded_reason: string | null
          id: string
          is_shopify: boolean
          label: string | null
          lines_raw: number | null
          order_id: string | null
          order_label: string | null
          original_invoice_ids: string[] | null
          run_id: string | null
          shipping_country: string | null
          shipping_ht: number | null
          shopify_reason: string | null
          source: string | null
          status: string | null
          synced_at: string
          total_ht: number | null
          total_tax: number | null
          total_ttc: number | null
        }
        ComputedFields: never
        Insert: {
          billing_country?: string | null
          counted?: boolean
          currency?: string | null
          currency_read_at?: string | null
          customer_id?: string | null
          customer_name?: string | null
          dated_at?: string | null
          doc_type: string
          erplain_id: number
          exchange_rate?: number | null
          excluded_reason?: string | null
          id: string
          is_shopify?: boolean
          label?: string | null
          lines_raw?: number | null
          order_id?: string | null
          order_label?: string | null
          original_invoice_ids?: string[] | null
          run_id?: string | null
          shipping_country?: string | null
          shipping_ht?: number | null
          shopify_reason?: string | null
          source?: string | null
          status?: string | null
          synced_at?: string
          total_ht?: number | null
          total_tax?: number | null
          total_ttc?: number | null
        }
        Update: {
          billing_country?: string | null
          counted?: boolean
          currency?: string | null
          currency_read_at?: string | null
          customer_id?: string | null
          customer_name?: string | null
          dated_at?: string | null
          doc_type?: string
          erplain_id?: number
          exchange_rate?: number | null
          excluded_reason?: string | null
          id?: string
          is_shopify?: boolean
          label?: string | null
          lines_raw?: number | null
          order_id?: string | null
          order_label?: string | null
          original_invoice_ids?: string[] | null
          run_id?: string | null
          shipping_country?: string | null
          shipping_ht?: number | null
          shopify_reason?: string | null
          source?: string | null
          status?: string | null
          synced_at?: string
          total_ht?: number | null
          total_tax?: number | null
          total_ttc?: number | null
        }
        Relationships: []
      }
      erplain_sales_lines: {
        Row: {
          amount_ht: number | null
          document_id: string
          id: string
          is_shipping: boolean
          label: string | null
          line_type: string | null
          quantity: number | null
          raw_total: number | null
          sku: string | null
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_ht?: number | null
          document_id: string
          id: string
          is_shipping?: boolean
          label?: string | null
          line_type?: string | null
          quantity?: number | null
          raw_total?: number | null
          sku?: string | null
          variant_id?: string | null
        }
        Update: {
          amount_ht?: number | null
          document_id?: string
          id?: string
          is_shipping?: boolean
          label?: string | null
          line_type?: string | null
          quantity?: number | null
          raw_total?: number | null
          sku?: string | null
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "erplain_sales_lines_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "erplain_sales_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erplain_sales_lines_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "sales_documents_accounting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erplain_sales_lines_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "sales_documents_eur"
            referencedColumns: ["id"]
          },
        ]
      }
      erplain_sales_sync_runs: {
        Row: {
          errors: NonNullable<Json>
          finished_at: string | null
          id: string
          message: string | null
          page: number
          phase: string
          schema: Json | null
          started_at: string
          started_by: string | null
          status: string
          totals: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          errors?: NonNullable<Json>
          finished_at?: string | null
          id?: string
          message?: string | null
          page?: number
          phase?: string
          schema?: Json | null
          started_at?: string
          started_by?: string | null
          status?: string
          totals?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          errors?: NonNullable<Json>
          finished_at?: string | null
          id?: string
          message?: string | null
          page?: number
          phase?: string
          schema?: Json | null
          started_at?: string
          started_by?: string | null
          status?: string
          totals?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      erplain_schema_cache: {
        Row: {
          data: NonNullable<Json>
          fetched_at: string
          type_name: string
        }
        ComputedFields: never
        Insert: {
          data: NonNullable<Json>
          fetched_at?: string
          type_name: string
        }
        Update: {
          data?: NonNullable<Json>
          fetched_at?: string
          type_name?: string
        }
        Relationships: []
      }
      erplain_stock_levels: {
        Row: {
          available: number | null
          id: number
          incoming: number | null
          location_id: number | null
          location_label: string | null
          on_hand: number | null
          reserved: number | null
          run_id: string | null
          sku: string | null
          synced_at: string
          variant_id: number | null
          variant_label: string | null
        }
        ComputedFields: never
        Insert: {
          available?: number | null
          id: number
          incoming?: number | null
          location_id?: number | null
          location_label?: string | null
          on_hand?: number | null
          reserved?: number | null
          run_id?: string | null
          sku?: string | null
          synced_at?: string
          variant_id?: number | null
          variant_label?: string | null
        }
        Update: {
          available?: number | null
          id?: number
          incoming?: number | null
          location_id?: number | null
          location_label?: string | null
          on_hand?: number | null
          reserved?: number | null
          run_id?: string | null
          sku?: string | null
          synced_at?: string
          variant_id?: number | null
          variant_label?: string | null
        }
        Relationships: []
      }
      erplain_sync_runs: {
        Row: {
          counts: NonNullable<Json>
          cursor: NonNullable<Json>
          error: string | null
          finished_at: string | null
          id: string
          notes: NonNullable<Json>
          started_at: string
          started_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          counts?: NonNullable<Json>
          cursor?: NonNullable<Json>
          error?: string | null
          finished_at?: string | null
          id?: string
          notes?: NonNullable<Json>
          started_at?: string
          started_by?: string | null
          status?: string
        }
        Update: {
          counts?: NonNullable<Json>
          cursor?: NonNullable<Json>
          error?: string | null
          finished_at?: string | null
          id?: string
          notes?: NonNullable<Json>
          started_at?: string
          started_by?: string | null
          status?: string
        }
        Relationships: []
      }
      financial_scenarios: {
        Row: {
          created_at: string
          id: string
          state_data: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          state_data?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          state_data?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ga4_daily_cube: {
        Row: {
          add_to_cart: number
          begin_checkout: number
          channel: string
          country: string | null
          country_code: string
          day: string
          device: string
          engaged_sessions: number
          new_users: number
          purchase_revenue: number
          purchases: number
          sessions: number
          synced_at: string
          view_item: number
        }
        ComputedFields: never
        Insert: {
          add_to_cart?: number
          begin_checkout?: number
          channel: string
          country?: string | null
          country_code: string
          day: string
          device: string
          engaged_sessions?: number
          new_users?: number
          purchase_revenue?: number
          purchases?: number
          sessions?: number
          synced_at?: string
          view_item?: number
        }
        Update: {
          add_to_cart?: number
          begin_checkout?: number
          channel?: string
          country?: string | null
          country_code?: string
          day?: string
          device?: string
          engaged_sessions?: number
          new_users?: number
          purchase_revenue?: number
          purchases?: number
          sessions?: number
          synced_at?: string
          view_item?: number
        }
        Relationships: []
      }
      ga4_daily_source: {
        Row: {
          day: string
          medium: string
          purchase_revenue: number
          purchases: number
          sessions: number
          source: string
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          day: string
          medium: string
          purchase_revenue?: number
          purchases?: number
          sessions?: number
          source: string
          synced_at?: string
        }
        Update: {
          day?: string
          medium?: string
          purchase_revenue?: number
          purchases?: number
          sessions?: number
          source?: string
          synced_at?: string
        }
        Relationships: []
      }
      ga4_daily_users: {
        Row: {
          day: string
          new_users: number
          sessions: number
          synced_at: string
          total_users: number
        }
        ComputedFields: never
        Insert: {
          day: string
          new_users?: number
          sessions?: number
          synced_at?: string
          total_users?: number
        }
        Update: {
          day?: string
          new_users?: number
          sessions?: number
          synced_at?: string
          total_users?: number
        }
        Relationships: []
      }
      ga4_sync_runs: {
        Row: {
          cube_rows: number
          day_rows: number
          finished_at: string | null
          id: number
          message: string | null
          mode: string
          period_from: string | null
          period_to: string | null
          source_rows: number
          started_at: string
          status: string
          triggered_by: string | null
        }
        ComputedFields: never
        Insert: {
          cube_rows?: number
          day_rows?: number
          finished_at?: string | null
          id?: number
          message?: string | null
          mode: string
          period_from?: string | null
          period_to?: string | null
          source_rows?: number
          started_at?: string
          status?: string
          triggered_by?: string | null
        }
        Update: {
          cube_rows?: number
          day_rows?: number
          finished_at?: string | null
          id?: number
          message?: string | null
          mode?: string
          period_from?: string | null
          period_to?: string | null
          source_rows?: number
          started_at?: string
          status?: string
          triggered_by?: string | null
        }
        Relationships: []
      }
      google_ads_campaign_daily: {
        Row: {
          campaign_id: number
          clicks: number
          conversions: number
          conversions_value: number
          cost: number
          customer_id: number
          day: string
          impressions: number
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: number
          clicks?: number
          conversions?: number
          conversions_value?: number
          cost?: number
          customer_id: number
          day: string
          impressions?: number
          synced_at?: string
        }
        Update: {
          campaign_id?: number
          clicks?: number
          conversions?: number
          conversions_value?: number
          cost?: number
          customer_id?: number
          day?: string
          impressions?: number
          synced_at?: string
        }
        Relationships: []
      }
      google_ads_campaign_drafts: {
        Row: {
          ad_content: NonNullable<Json>
          bidding: NonNullable<Json>
          campaign_type: string
          conflict_check: Json | null
          countries: string[]
          created_at: string
          created_by: string
          daily_budget: number | null
          id: string
          languages: string[]
          name: string
          notes: string | null
          products: NonNullable<Json>
          source: string
          source_ref: Json | null
          status: string
          updated_at: string
          validated_at: string | null
          validated_by: string | null
        }
        ComputedFields: never
        Insert: {
          ad_content?: NonNullable<Json>
          bidding?: NonNullable<Json>
          campaign_type?: string
          conflict_check?: Json | null
          countries?: string[]
          created_at?: string
          created_by: string
          daily_budget?: number | null
          id?: string
          languages?: string[]
          name: string
          notes?: string | null
          products?: NonNullable<Json>
          source?: string
          source_ref?: Json | null
          status?: string
          updated_at?: string
          validated_at?: string | null
          validated_by?: string | null
        }
        Update: {
          ad_content?: NonNullable<Json>
          bidding?: NonNullable<Json>
          campaign_type?: string
          conflict_check?: Json | null
          countries?: string[]
          created_at?: string
          created_by?: string
          daily_budget?: number | null
          id?: string
          languages?: string[]
          name?: string
          notes?: string | null
          products?: NonNullable<Json>
          source?: string
          source_ref?: Json | null
          status?: string
          updated_at?: string
          validated_at?: string | null
          validated_by?: string | null
        }
        Relationships: []
      }
      google_ads_campaigns: {
        Row: {
          channel_type: string | null
          customer_id: number
          id: number
          name: string | null
          status: string | null
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          channel_type?: string | null
          customer_id: number
          id: number
          name?: string | null
          status?: string | null
          synced_at?: string
        }
        Update: {
          channel_type?: string | null
          customer_id?: number
          id?: number
          name?: string | null
          status?: string | null
          synced_at?: string
        }
        Relationships: []
      }
      google_ads_country_daily: {
        Row: {
          campaign_id: number
          clicks: number
          conversions: number
          conversions_value: number
          cost: number
          country_code: string | null
          country_id: number
          customer_id: number
          day: string
          impressions: number
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: number
          clicks?: number
          conversions?: number
          conversions_value?: number
          cost?: number
          country_code?: string | null
          country_id: number
          customer_id: number
          day: string
          impressions?: number
          synced_at?: string
        }
        Update: {
          campaign_id?: number
          clicks?: number
          conversions?: number
          conversions_value?: number
          cost?: number
          country_code?: string | null
          country_id?: number
          customer_id?: number
          day?: string
          impressions?: number
          synced_at?: string
        }
        Relationships: []
      }
      google_ads_pilot_actions: {
        Row: {
          analysis_id: string | null
          campaign_id: number | null
          campaign_name: string | null
          confidence: string | null
          created_at: string
          created_by: string
          current_value: string | null
          dedupe_key: string
          draft_id: string | null
          estimated_impact: string | null
          evidence: string | null
          executed_at: string | null
          id: string
          kind: string
          note: string | null
          proposed_daily_budget: number | null
          proposed_target_roas: number | null
          proposed_value: string | null
          publish_action_id: string | null
          risks: string | null
          status: string
          task_id: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          analysis_id?: string | null
          campaign_id?: number | null
          campaign_name?: string | null
          confidence?: string | null
          created_at?: string
          created_by: string
          current_value?: string | null
          dedupe_key: string
          draft_id?: string | null
          estimated_impact?: string | null
          evidence?: string | null
          executed_at?: string | null
          id?: string
          kind: string
          note?: string | null
          proposed_daily_budget?: number | null
          proposed_target_roas?: number | null
          proposed_value?: string | null
          publish_action_id?: string | null
          risks?: string | null
          status?: string
          task_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          analysis_id?: string | null
          campaign_id?: number | null
          campaign_name?: string | null
          confidence?: string | null
          created_at?: string
          created_by?: string
          current_value?: string | null
          dedupe_key?: string
          draft_id?: string | null
          estimated_impact?: string | null
          evidence?: string | null
          executed_at?: string | null
          id?: string
          kind?: string
          note?: string | null
          proposed_daily_budget?: number | null
          proposed_target_roas?: number | null
          proposed_value?: string | null
          publish_action_id?: string | null
          risks?: string | null
          status?: string
          task_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      google_ads_publish_actions: {
        Row: {
          action_kind: string
          approved_at: string | null
          approved_by: string | null
          created_at: string
          draft_id: string | null
          draft_snapshot: NonNullable<Json>
          error: string | null
          executed_at: string | null
          google_response: Json | null
          id: string
          operations: NonNullable<Json>
          pilot_action_id: string | null
          preflight: Json | null
          requested_by: string
          status: string
          summary: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_kind: string
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          draft_id?: string | null
          draft_snapshot: NonNullable<Json>
          error?: string | null
          executed_at?: string | null
          google_response?: Json | null
          id?: string
          operations: NonNullable<Json>
          pilot_action_id?: string | null
          preflight?: Json | null
          requested_by: string
          status?: string
          summary: string
          updated_at?: string
        }
        Update: {
          action_kind?: string
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          draft_id?: string | null
          draft_snapshot?: NonNullable<Json>
          error?: string | null
          executed_at?: string | null
          google_response?: Json | null
          id?: string
          operations?: NonNullable<Json>
          pilot_action_id?: string | null
          preflight?: Json | null
          requested_by?: string
          status?: string
          summary?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_ads_publish_actions_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "google_ads_campaign_drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "google_ads_publish_actions_pilot_action_id_fkey"
            columns: ["pilot_action_id"]
            isOneToOne: false
            referencedRelation: "google_ads_pilot_actions"
            referencedColumns: ["id"]
          },
        ]
      }
      google_ads_structure_snapshots: {
        Row: {
          counts: NonNullable<Json>
          data: NonNullable<Json>
          errors: NonNullable<Json>
          finished_at: string | null
          id: string
          mode: string
          status: string
          taken_at: string
          triggered_by: string | null
        }
        ComputedFields: never
        Insert: {
          counts?: NonNullable<Json>
          data?: NonNullable<Json>
          errors?: NonNullable<Json>
          finished_at?: string | null
          id?: string
          mode?: string
          status?: string
          taken_at?: string
          triggered_by?: string | null
        }
        Update: {
          counts?: NonNullable<Json>
          data?: NonNullable<Json>
          errors?: NonNullable<Json>
          finished_at?: string | null
          id?: string
          mode?: string
          status?: string
          taken_at?: string
          triggered_by?: string | null
        }
        Relationships: []
      }
      google_ads_sync_runs: {
        Row: {
          campaign_rows: number
          campaigns: number
          country_rows: number
          finished_at: string | null
          id: number
          message: string | null
          mode: string
          period_from: string | null
          period_to: string | null
          started_at: string
          status: string
          triggered_by: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_rows?: number
          campaigns?: number
          country_rows?: number
          finished_at?: string | null
          id?: number
          message?: string | null
          mode: string
          period_from?: string | null
          period_to?: string | null
          started_at?: string
          status?: string
          triggered_by?: string | null
        }
        Update: {
          campaign_rows?: number
          campaigns?: number
          country_rows?: number
          finished_at?: string | null
          id?: number
          message?: string | null
          mode?: string
          period_from?: string | null
          period_to?: string | null
          started_at?: string
          status?: string
          triggered_by?: string | null
        }
        Relationships: []
      }
      marketing_ai_analyses: {
        Row: {
          cache_key: string
          created_at: string
          created_by: string | null
          filters: NonNullable<Json>
          id: string
          kind: string
          model: string
          period_from: string
          period_to: string
          result: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cache_key: string
          created_at?: string
          created_by?: string | null
          filters?: NonNullable<Json>
          id?: string
          kind?: string
          model: string
          period_from: string
          period_to: string
          result: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          cache_key?: string
          created_at?: string
          created_by?: string | null
          filters?: NonNullable<Json>
          id?: string
          kind?: string
          model?: string
          period_from?: string
          period_to?: string
          result?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      marketing_task_events: {
        Row: {
          author_id: string | null
          author_name: string | null
          body: string
          created_at: string
          id: string
          kind: string
          task_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          author_name?: string | null
          body: string
          created_at?: string
          id?: string
          kind?: string
          task_id: string
        }
        Update: {
          author_id?: string | null
          author_name?: string | null
          body?: string
          created_at?: string
          id?: string
          kind?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_task_events_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "marketing_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_tasks: {
        Row: {
          assignee_label: string | null
          assignee_user_id: string | null
          campaign: string | null
          channel: string | null
          completed_at: string | null
          country: string | null
          created_at: string
          created_by: string | null
          dedupe_key: string | null
          description: string | null
          due_date: string | null
          id: string
          last_recommended_at: string | null
          priority: string
          product: string | null
          recurrence_count: number
          results: string | null
          source: string
          source_analysis_id: string | null
          source_recommendation: Json | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignee_label?: string | null
          assignee_user_id?: string | null
          campaign?: string | null
          channel?: string | null
          completed_at?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          dedupe_key?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          last_recommended_at?: string | null
          priority?: string
          product?: string | null
          recurrence_count?: number
          results?: string | null
          source?: string
          source_analysis_id?: string | null
          source_recommendation?: Json | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assignee_label?: string | null
          assignee_user_id?: string | null
          campaign?: string | null
          channel?: string | null
          completed_at?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          dedupe_key?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          last_recommended_at?: string | null
          priority?: string
          product?: string | null
          recurrence_count?: number
          results?: string | null
          source?: string
          source_analysis_id?: string | null
          source_recommendation?: Json | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_tasks_source_analysis_id_fkey"
            columns: ["source_analysis_id"]
            isOneToOne: false
            referencedRelation: "marketing_ai_analyses"
            referencedColumns: ["id"]
          },
        ]
      }
      merchant_catalog_selections: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          id: string
          item_keys: string[]
          kind: string
          name: string
          rules: NonNullable<Json>
          target_country: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          item_keys?: string[]
          kind?: string
          name: string
          rules?: NonNullable<Json>
          target_country?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          item_keys?: string[]
          kind?: string
          name?: string
          rules?: NonNullable<Json>
          target_country?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      merchant_manual_matches: {
        Row: {
          created_at: string
          created_by: string
          note: string | null
          offer_id: string
          shopify_variant_id: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          note?: string | null
          offer_id: string
          shopify_variant_id: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          note?: string | null
          offer_id?: string
          shopify_variant_id?: number
          updated_at?: string
        }
        Relationships: []
      }
      merchant_offer_countries: {
        Row: {
          country: string
          destinations: NonNullable<Json>
          offer_name: string
          status: string
        }
        ComputedFields: never
        Insert: {
          country: string
          destinations?: NonNullable<Json>
          offer_name: string
          status: string
        }
        Update: {
          country?: string
          destinations?: NonNullable<Json>
          offer_name?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "merchant_offer_countries_offer_name_fkey"
            columns: ["offer_name"]
            isOneToOne: false
            referencedRelation: "merchant_offers"
            referencedColumns: ["name"]
          },
        ]
      }
      merchant_offers: {
        Row: {
          availability: string | null
          brand: string | null
          color: string | null
          content_language: string | null
          currency: string | null
          custom_label_0: string | null
          custom_label_1: string | null
          custom_label_2: string | null
          custom_label_3: string | null
          custom_label_4: string | null
          feed_label: string | null
          gtin: string | null
          image_link: string | null
          issues: NonNullable<Json>
          item_group_id: string | null
          last_run_id: string | null
          link: string | null
          match_method: string
          mpn: string | null
          name: string
          offer_id: string
          price: number | null
          product_type: string | null
          shopify_product_id: number | null
          shopify_variant_id: number | null
          size: string | null
          sku: string | null
          synced_at: string
          title: string | null
        }
        ComputedFields: never
        Insert: {
          availability?: string | null
          brand?: string | null
          color?: string | null
          content_language?: string | null
          currency?: string | null
          custom_label_0?: string | null
          custom_label_1?: string | null
          custom_label_2?: string | null
          custom_label_3?: string | null
          custom_label_4?: string | null
          feed_label?: string | null
          gtin?: string | null
          image_link?: string | null
          issues?: NonNullable<Json>
          item_group_id?: string | null
          last_run_id?: string | null
          link?: string | null
          match_method?: string
          mpn?: string | null
          name: string
          offer_id: string
          price?: number | null
          product_type?: string | null
          shopify_product_id?: number | null
          shopify_variant_id?: number | null
          size?: string | null
          sku?: string | null
          synced_at?: string
          title?: string | null
        }
        Update: {
          availability?: string | null
          brand?: string | null
          color?: string | null
          content_language?: string | null
          currency?: string | null
          custom_label_0?: string | null
          custom_label_1?: string | null
          custom_label_2?: string | null
          custom_label_3?: string | null
          custom_label_4?: string | null
          feed_label?: string | null
          gtin?: string | null
          image_link?: string | null
          issues?: NonNullable<Json>
          item_group_id?: string | null
          last_run_id?: string | null
          link?: string | null
          match_method?: string
          mpn?: string | null
          name?: string
          offer_id?: string
          price?: number | null
          product_type?: string | null
          shopify_product_id?: number | null
          shopify_variant_id?: number | null
          size?: string | null
          sku?: string | null
          synced_at?: string
          title?: string | null
        }
        Relationships: []
      }
      merchant_sync_runs: {
        Row: {
          error: string | null
          finished_at: string | null
          id: string
          matched: number
          mode: string
          offers_read: number
          page_token: string | null
          removed: number
          started_at: string
          status: string
          triggered_by: string | null
        }
        ComputedFields: never
        Insert: {
          error?: string | null
          finished_at?: string | null
          id?: string
          matched?: number
          mode?: string
          offers_read?: number
          page_token?: string | null
          removed?: number
          started_at?: string
          status?: string
          triggered_by?: string | null
        }
        Update: {
          error?: string | null
          finished_at?: string | null
          id?: string
          matched?: number
          mode?: string
          offers_read?: number
          page_token?: string | null
          removed?: number
          started_at?: string
          status?: string
          triggered_by?: string | null
        }
        Relationships: []
      }
      meta_ads_campaign_daily: {
        Row: {
          account_id: string
          campaign_id: number
          clicks: number
          day: string
          impressions: number
          purchase_value: number
          purchases: number
          spend: number
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          campaign_id: number
          clicks?: number
          day: string
          impressions?: number
          purchase_value?: number
          purchases?: number
          spend?: number
          synced_at?: string
        }
        Update: {
          account_id?: string
          campaign_id?: number
          clicks?: number
          day?: string
          impressions?: number
          purchase_value?: number
          purchases?: number
          spend?: number
          synced_at?: string
        }
        Relationships: []
      }
      meta_ads_campaigns: {
        Row: {
          account_id: string
          id: number
          name: string | null
          objective: string | null
          status: string | null
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          id: number
          name?: string | null
          objective?: string | null
          status?: string | null
          synced_at?: string
        }
        Update: {
          account_id?: string
          id?: number
          name?: string | null
          objective?: string | null
          status?: string | null
          synced_at?: string
        }
        Relationships: []
      }
      meta_ads_country_daily: {
        Row: {
          account_id: string
          campaign_id: number
          clicks: number
          country_code: string
          day: string
          impressions: number
          purchase_value: number
          purchases: number
          spend: number
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          campaign_id: number
          clicks?: number
          country_code: string
          day: string
          impressions?: number
          purchase_value?: number
          purchases?: number
          spend?: number
          synced_at?: string
        }
        Update: {
          account_id?: string
          campaign_id?: number
          clicks?: number
          country_code?: string
          day?: string
          impressions?: number
          purchase_value?: number
          purchases?: number
          spend?: number
          synced_at?: string
        }
        Relationships: []
      }
      meta_ads_sync_runs: {
        Row: {
          campaign_rows: number
          campaigns: number
          country_rows: number
          finished_at: string | null
          id: number
          message: string | null
          mode: string
          period_from: string | null
          period_to: string | null
          started_at: string
          status: string
          triggered_by: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_rows?: number
          campaigns?: number
          country_rows?: number
          finished_at?: string | null
          id?: number
          message?: string | null
          mode: string
          period_from?: string | null
          period_to?: string | null
          started_at?: string
          status?: string
          triggered_by?: string | null
        }
        Update: {
          campaign_rows?: number
          campaigns?: number
          country_rows?: number
          finished_at?: string | null
          id?: number
          message?: string | null
          mode?: string
          period_from?: string | null
          period_to?: string | null
          started_at?: string
          status?: string
          triggered_by?: string | null
        }
        Relationships: []
      }
      outlook_order_submissions: {
        Row: {
          created_at: string
          created_by: string
          customer_id: string
          customer_name: string | null
          erplain_order_id: string | null
          erplain_order_label: string | null
          error: string | null
          id: string
          lines: NonNullable<Json>
          message_key: string
          payload: NonNullable<Json>
          sender_email: string | null
          status: string
          subject: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          customer_id: string
          customer_name?: string | null
          erplain_order_id?: string | null
          erplain_order_label?: string | null
          error?: string | null
          id?: string
          lines?: NonNullable<Json>
          message_key: string
          payload?: NonNullable<Json>
          sender_email?: string | null
          status?: string
          subject?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          customer_id?: string
          customer_name?: string | null
          erplain_order_id?: string | null
          erplain_order_label?: string | null
          error?: string | null
          id?: string
          lines?: NonNullable<Json>
          message_key?: string
          payload?: NonNullable<Json>
          sender_email?: string | null
          status?: string
          subject?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      page_images: {
        Row: {
          id: string
          image_url: string
          page_key: string
          slot_key: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          image_url: string
          page_key: string
          slot_key: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: string
          image_url?: string
          page_key?: string
          slot_key?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      pipe_channel_rules: {
        Row: {
          channel: string
          created_at: string
          enabled: boolean
          field: string
          id: string
          name: string
          operator: string
          priority: number
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          enabled?: boolean
          field: string
          id?: string
          name: string
          operator: string
          priority?: number
          updated_at?: string
          value: string
        }
        Update: {
          channel?: string
          created_at?: string
          enabled?: boolean
          field?: string
          id?: string
          name?: string
          operator?: string
          priority?: number
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      planned_catalog_products: {
        Row: {
          color: string | null
          created_at: string
          ean: string | null
          family: string | null
          label: string | null
          model_code: string | null
          ppc_ht: number | null
          ppc_ttc: number | null
          prices: Json | null
          sku: string
          source: string
          status_2027: string | null
          updated_at: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          ean?: string | null
          family?: string | null
          label?: string | null
          model_code?: string | null
          ppc_ht?: number | null
          ppc_ttc?: number | null
          prices?: Json | null
          sku: string
          source?: string
          status_2027?: string | null
          updated_at?: string
          variant_id?: string | null
        }
        Update: {
          color?: string | null
          created_at?: string
          ean?: string | null
          family?: string | null
          label?: string | null
          model_code?: string | null
          ppc_ht?: number | null
          ppc_ttc?: number | null
          prices?: Json | null
          sku?: string
          source?: string
          status_2027?: string | null
          updated_at?: string
          variant_id?: string | null
        }
        Relationships: []
      }
      price_import_sessions: {
        Row: {
          created_at: string
          expected_products: number
          file_name: string
          id: string
          mappings: NonNullable<Json>
          result: Json | null
          rules: NonNullable<Json>
          status: string
          tiers: string[] | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expected_products: number
          file_name: string
          id?: string
          mappings?: NonNullable<Json>
          result?: Json | null
          rules?: NonNullable<Json>
          status?: string
          tiers?: string[] | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          expected_products?: number
          file_name?: string
          id?: string
          mappings?: NonNullable<Json>
          result?: Json | null
          rules?: NonNullable<Json>
          status?: string
          tiers?: string[] | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      price_import_staging: {
        Row: {
          created_at: string
          product: NonNullable<Json>
          session_id: string
          sku: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          product: NonNullable<Json>
          session_id: string
          sku: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          product?: NonNullable<Json>
          session_id?: string
          sku?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "price_import_staging_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "price_import_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      price_list_items: {
        Row: {
          color: string | null
          created_at: string
          discontinued: boolean
          ean: string | null
          family: string | null
          id: string
          label: string | null
          manual_match: boolean | null
          match_status: string
          model_code: string | null
          ppc_ht: number | null
          ppc_ttc: number | null
          price_ht: number | null
          price_list_id: string
          sheet: string | null
          sku: string
          sku_erplain: string | null
          status_2027: string | null
          suggestion: string | null
          updated_at: string | null
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          discontinued?: boolean
          ean?: string | null
          family?: string | null
          id?: string
          label?: string | null
          manual_match?: boolean | null
          match_status?: string
          model_code?: string | null
          ppc_ht?: number | null
          ppc_ttc?: number | null
          price_ht?: number | null
          price_list_id: string
          sheet?: string | null
          sku: string
          sku_erplain?: string | null
          status_2027?: string | null
          suggestion?: string | null
          updated_at?: string | null
          variant_id?: string | null
        }
        Update: {
          color?: string | null
          created_at?: string
          discontinued?: boolean
          ean?: string | null
          family?: string | null
          id?: string
          label?: string | null
          manual_match?: boolean | null
          match_status?: string
          model_code?: string | null
          ppc_ht?: number | null
          ppc_ttc?: number | null
          price_ht?: number | null
          price_list_id?: string
          sheet?: string | null
          sku?: string
          sku_erplain?: string | null
          status_2027?: string | null
          suggestion?: string | null
          updated_at?: string | null
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "price_list_items_price_list_id_fkey"
            columns: ["price_list_id"]
            isOneToOne: false
            referencedRelation: "price_lists"
            referencedColumns: ["id"]
          },
        ]
      }
      price_lists: {
        Row: {
          created_at: string
          file_name: string | null
          id: string
          imported_by: string | null
          tier: string
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name?: string | null
          id?: string
          imported_by?: string | null
          tier: string
          updated_at?: string
          year: number
        }
        Update: {
          created_at?: string
          file_name?: string | null
          id?: string
          imported_by?: string | null
          tier?: string
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      pricing_config: {
        Row: {
          config_data: NonNullable<Json>
          created_at: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          config_data?: NonNullable<Json>
          created_at?: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          config_data?: NonNullable<Json>
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      product_catalog: {
        Row: {
          category: string | null
          color: string | null
          created_at: string
          ean: string | null
          ean_read_at: string | null
          erplain_active: boolean | null
          label: string | null
          model_code: string | null
          sku: string | null
          source: string
          status: string | null
          status_2027: string | null
          subcategory: string | null
          updated_at: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          color?: string | null
          created_at?: string
          ean?: string | null
          ean_read_at?: string | null
          erplain_active?: boolean | null
          label?: string | null
          model_code?: string | null
          sku?: string | null
          source?: string
          status?: string | null
          status_2027?: string | null
          subcategory?: string | null
          updated_at?: string
          variant_id: string
        }
        Update: {
          category?: string | null
          color?: string | null
          created_at?: string
          ean?: string | null
          ean_read_at?: string | null
          erplain_active?: boolean | null
          label?: string | null
          model_code?: string | null
          sku?: string | null
          source?: string
          status?: string | null
          status_2027?: string | null
          subcategory?: string | null
          updated_at?: string
          variant_id?: string
        }
        Relationships: []
      }
      product_category_rules: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          kind: string
          pattern: string
          priority: number
          updated_at: string
          value: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          kind: string
          pattern: string
          priority?: number
          updated_at?: string
          value?: string | null
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          kind?: string
          pattern?: string
          priority?: number
          updated_at?: string
          value?: string | null
        }
        Relationships: []
      }
      sales_budgets: {
        Row: {
          amount: number
          created_at: string
          month: number
          updated_at: string
          updated_by: string | null
          year: number
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          month: number
          updated_at?: string
          updated_by?: string | null
          year: number
        }
        Update: {
          amount?: number
          created_at?: string
          month?: number
          updated_at?: string
          updated_by?: string | null
          year?: number
        }
        Relationships: []
      }
      sales_order_backlog: {
        Row: {
          created_at: string
          month: number
          orders: number
          read_at: string
          segment: string
          unbilled_ht: number
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          month: number
          orders?: number
          read_at?: string
          segment: string
          unbilled_ht?: number
          updated_at?: string
          year: number
        }
        Update: {
          created_at?: string
          month?: number
          orders?: number
          read_at?: string
          segment?: string
          unbilled_ht?: number
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      sav_tickets: {
        Row: {
          bl_reference: string | null
          bl_send_date: string | null
          client_returned_product: boolean | null
          created_at: string
          customer_id: string | null
          customer_name: string | null
          customer_type: string
          deleted_at: string | null
          id: string
          invoice_number: string | null
          is_under_warranty: boolean | null
          media_received: boolean | null
          notes: string | null
          open_date: string
          parts_sent_for_repair: string | null
          problem_description: string | null
          product_sku: string | null
          status: string
          ticket_number: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bl_reference?: string | null
          bl_send_date?: string | null
          client_returned_product?: boolean | null
          created_at?: string
          customer_id?: string | null
          customer_name?: string | null
          customer_type?: string
          deleted_at?: string | null
          id?: string
          invoice_number?: string | null
          is_under_warranty?: boolean | null
          media_received?: boolean | null
          notes?: string | null
          open_date?: string
          parts_sent_for_repair?: string | null
          problem_description?: string | null
          product_sku?: string | null
          status?: string
          ticket_number: string
          updated_at?: string
          user_id: string
        }
        Update: {
          bl_reference?: string | null
          bl_send_date?: string | null
          client_returned_product?: boolean | null
          created_at?: string
          customer_id?: string | null
          customer_name?: string | null
          customer_type?: string
          deleted_at?: string | null
          id?: string
          invoice_number?: string | null
          is_under_warranty?: boolean | null
          media_received?: boolean | null
          notes?: string | null
          open_date?: string
          parts_sent_for_repair?: string | null
          problem_description?: string | null
          product_sku?: string | null
          status?: string
          ticket_number?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sav_tickets_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      shopify_order_lines: {
        Row: {
          current_quantity: number
          id: number
          net_amount: number
          order_id: number
          product_id: number | null
          quantity: number
          sku: string | null
          title: string | null
          variant_id: number | null
          variant_title: string | null
        }
        ComputedFields: never
        Insert: {
          current_quantity?: number
          id: number
          net_amount?: number
          order_id: number
          product_id?: number | null
          quantity?: number
          sku?: string | null
          title?: string | null
          variant_id?: number | null
          variant_title?: string | null
        }
        Update: {
          current_quantity?: number
          id?: number
          net_amount?: number
          order_id?: number
          product_id?: number | null
          quantity?: number
          sku?: string | null
          title?: string | null
          variant_id?: number | null
          variant_title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shopify_order_lines_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "shopify_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      shopify_orders: {
        Row: {
          cancelled_at: string | null
          country_code: string | null
          created_at_shop: string
          currency: string | null
          customer_id: number | null
          financial_status: string | null
          fulfillment_status: string | null
          id: number
          name: string | null
          net_revenue: number
          processed_at: string | null
          source_name: string | null
          subtotal: number
          synced_at: string
          test: boolean
          total_discounts: number
          total_price: number
          total_refunded: number
          total_shipping: number
          total_tax: number
          updated_at_shop: string | null
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          country_code?: string | null
          created_at_shop: string
          currency?: string | null
          customer_id?: number | null
          financial_status?: string | null
          fulfillment_status?: string | null
          id: number
          name?: string | null
          net_revenue?: number
          processed_at?: string | null
          source_name?: string | null
          subtotal?: number
          synced_at?: string
          test?: boolean
          total_discounts?: number
          total_price?: number
          total_refunded?: number
          total_shipping?: number
          total_tax?: number
          updated_at_shop?: string | null
        }
        Update: {
          cancelled_at?: string | null
          country_code?: string | null
          created_at_shop?: string
          currency?: string | null
          customer_id?: number | null
          financial_status?: string | null
          fulfillment_status?: string | null
          id?: number
          name?: string | null
          net_revenue?: number
          processed_at?: string | null
          source_name?: string | null
          subtotal?: number
          synced_at?: string
          test?: boolean
          total_discounts?: number
          total_price?: number
          total_refunded?: number
          total_shipping?: number
          total_tax?: number
          updated_at_shop?: string | null
        }
        Relationships: []
      }
      shopify_products: {
        Row: {
          id: number
          product_type: string | null
          status: string | null
          synced_at: string
          title: string | null
          updated_at_shop: string | null
          vendor: string | null
        }
        ComputedFields: never
        Insert: {
          id: number
          product_type?: string | null
          status?: string | null
          synced_at?: string
          title?: string | null
          updated_at_shop?: string | null
          vendor?: string | null
        }
        Update: {
          id?: number
          product_type?: string | null
          status?: string | null
          synced_at?: string
          title?: string | null
          updated_at_shop?: string | null
          vendor?: string | null
        }
        Relationships: []
      }
      shopify_refunds: {
        Row: {
          amount: number
          created_at_shop: string | null
          id: number
          order_id: number
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at_shop?: string | null
          id: number
          order_id: number
        }
        Update: {
          amount?: number
          created_at_shop?: string | null
          id?: number
          order_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "shopify_refunds_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "shopify_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      shopify_sync_runs: {
        Row: {
          cursor: string | null
          errors: NonNullable<Json>
          finished_at: string | null
          id: number
          message: string | null
          mode: string
          orders_imported: number
          orders_updated: number
          pages: number
          period_from: string | null
          period_label: string | null
          period_to: string | null
          phase: string
          products_synced: number
          started_at: string
          status: string
          triggered_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cursor?: string | null
          errors?: NonNullable<Json>
          finished_at?: string | null
          id?: number
          message?: string | null
          mode?: string
          orders_imported?: number
          orders_updated?: number
          pages?: number
          period_from?: string | null
          period_label?: string | null
          period_to?: string | null
          phase?: string
          products_synced?: number
          started_at?: string
          status?: string
          triggered_by?: string | null
          updated_at?: string
        }
        Update: {
          cursor?: string | null
          errors?: NonNullable<Json>
          finished_at?: string | null
          id?: number
          message?: string | null
          mode?: string
          orders_imported?: number
          orders_updated?: number
          pages?: number
          period_from?: string | null
          period_label?: string | null
          period_to?: string | null
          phase?: string
          products_synced?: number
          started_at?: string
          status?: string
          triggered_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      shopify_variants: {
        Row: {
          id: number
          price: number | null
          product_id: number | null
          sku: string | null
          synced_at: string
          title: string | null
          unit_cost: number | null
        }
        ComputedFields: never
        Insert: {
          id: number
          price?: number | null
          product_id?: number | null
          sku?: string | null
          synced_at?: string
          title?: string | null
          unit_cost?: number | null
        }
        Update: {
          id?: number
          price?: number | null
          product_id?: number | null
          sku?: string | null
          synced_at?: string
          title?: string | null
          unit_cost?: number | null
        }
        Relationships: []
      }
      snapshots: {
        Row: {
          comment: string | null
          created_at: string
          creator_email: string | null
          id: string
          name: string
          snapshot_type: string
          state_data: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          creator_email?: string | null
          id?: string
          name: string
          snapshot_type?: string
          state_data?: NonNullable<Json>
          user_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          creator_email?: string | null
          id?: string
          name?: string
          snapshot_type?: string
          state_data?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      tab_permissions: {
        Row: {
          id: string
          permission: string
          role: Database["public"]["Enums"]["app_role"]
          tab_key: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          permission?: string
          role: Database["public"]["Enums"]["app_role"]
          tab_key: string
        }
        Update: {
          id?: string
          permission?: string
          role?: Database["public"]["Enums"]["app_role"]
          tab_key?: string
        }
        Relationships: []
      }
      tab_saves: {
        Row: {
          created_at: string
          creator_email: string | null
          data: NonNullable<Json>
          id: string
          name: string
          tab_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_email?: string | null
          data: NonNullable<Json>
          id?: string
          name: string
          tab_key: string
          user_id?: string
        }
        Update: {
          created_at?: string
          creator_email?: string | null
          data?: NonNullable<Json>
          id?: string
          name?: string
          tab_key?: string
          user_id?: string
        }
        Relationships: []
      }
      task_history: {
        Row: {
          action: string
          created_at: string
          details: string | null
          id: string
          task_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: string | null
          id?: string
          task_id: string
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          details?: string | null
          id?: string
          task_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_history_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          notification_type: string
          task_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          notification_type?: string
          task_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          notification_type?: string
          task_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_notifications_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          assigned_by: string | null
          assigned_to: string | null
          completed_at: string | null
          context: string | null
          created_at: string
          customer_id: string | null
          description: string | null
          due_date: string | null
          id: string
          meeting_id: string | null
          priority: string
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          assigned_to?: string | null
          completed_at?: string | null
          context?: string | null
          created_at?: string
          customer_id?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          meeting_id?: string | null
          priority?: string
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          assigned_to?: string | null
          completed_at?: string | null
          context?: string | null
          created_at?: string
          customer_id?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          meeting_id?: string | null
          priority?: string
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      timetracking_categories: {
        Row: {
          color: string | null
          created_at: string
          id: string
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          id?: string
          name: string
          user_id: string
        }
        Update: {
          color?: string | null
          created_at?: string
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      timetracking_entries: {
        Row: {
          category_id: string | null
          comments: string | null
          created_at: string
          date: string
          duration_minutes: number
          id: string
          task_description: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          comments?: string | null
          created_at?: string
          date?: string
          duration_minutes?: number
          id?: string
          task_description: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category_id?: string | null
          comments?: string | null
          created_at?: string
          date?: string
          duration_minutes?: number
          id?: string
          task_description?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "timetracking_entries_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "timetracking_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      user_approval_history: {
        Row: {
          action: string
          created_at: string
          details: Json | null
          id: string
          performed_by: string | null
          performed_by_email: string | null
          target_email: string | null
          target_user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: Json | null
          id?: string
          performed_by?: string | null
          performed_by_email?: string | null
          target_email?: string | null
          target_user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json | null
          id?: string
          performed_by?: string | null
          performed_by_email?: string | null
          target_email?: string | null
          target_user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          approved: boolean
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved?: boolean
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          approved?: boolean
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      sales_documents_accounting: {
        Row: {
          billing_country: string | null
          cancellation_counterpart: string | null
          cancellation_method: string | null
          counted: boolean | null
          currency: string | null
          currency_read_at: string | null
          currency_status: string | null
          customer_id: string | null
          customer_name: string | null
          dated_at: string | null
          doc_type: string | null
          erplain_id: number | null
          eur_factor: number | null
          exchange_rate: number | null
          excluded_reason: string | null
          id: string | null
          is_shopify: boolean | null
          label: string | null
          lines_raw: number | null
          order_id: string | null
          order_label: string | null
          original_invoice_ids: string[] | null
          original_shipping_ht: number | null
          original_total_ht: number | null
          run_id: string | null
          shipping_country: string | null
          shipping_ht: number | null
          shopify_reason: string | null
          source: string | null
          status: string | null
          synced_at: string | null
          total_ht: number | null
          total_tax: number | null
          total_ttc: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      sales_documents_eur: {
        Row: {
          billing_country: string | null
          counted: boolean | null
          currency: string | null
          currency_read_at: string | null
          currency_status: string | null
          customer_id: string | null
          customer_name: string | null
          dated_at: string | null
          doc_type: string | null
          erplain_id: number | null
          eur_factor: number | null
          exchange_rate: number | null
          excluded_reason: string | null
          id: string | null
          is_shopify: boolean | null
          label: string | null
          lines_raw: number | null
          order_id: string | null
          order_label: string | null
          original_invoice_ids: string[] | null
          original_shipping_ht: number | null
          original_total_ht: number | null
          run_id: string | null
          shipping_country: string | null
          shipping_ht: number | null
          shopify_reason: string | null
          source: string | null
          status: string | null
          synced_at: string | null
          total_ht: number | null
          total_tax: number | null
          total_ttc: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      sales_lines_accounting: {
        Row: {
          amount_ht: number | null
          document_id: string | null
          id: string | null
          is_shipping: boolean | null
          label: string | null
          line_type: string | null
          quantity: number | null
          raw_total: number | null
          sku: string | null
          variant_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "erplain_sales_lines_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "erplain_sales_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erplain_sales_lines_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "sales_documents_accounting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erplain_sales_lines_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "sales_documents_eur"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      apply_customer_rules: { Args: Record<PropertyKey, never>; Returns: Json }
      apply_customer_rules_guarded: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      assign_customer_channels: {
        Args: { _channel: string; _ids: string[] }
        Returns: number
      }
      b2c_ad_margin: {
        Args: {
          _from: string
          _include_shipping?: boolean
          _ship_cost_per_doc?: number
          _to: string
        }
        Returns: Json
      }
      bump_erplain_mo_reference: { Args: { _min: number }; Returns: undefined }
      current_user_can_write_plan_atelier: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      current_user_classification_access: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_user_marketing_access: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_user_tab_access: { Args: { _tab: string }; Returns: string }
      customer_channel: { Args: { _customer_id: string }; Returns: string }
      ga4_dashboard: {
        Args: {
          _channel?: string
          _country?: string
          _device?: string
          _from: string
          _to: string
        }
        Returns: Json
      }
      get_user_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      google_ads_country_vs_shopify: { Args: { _days?: number }; Returns: Json }
      google_ads_dashboard: {
        Args: { _from: string; _to: string }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_user_approved: { Args: { _user_id: string }; Returns: boolean }
      marketing_cockpit: {
        Args: { _from: string; _split: string; _to: string }
        Returns: Json
      }
      marketing_strategy_summary: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      merchant_catalog_sales: { Args: { _days?: number }; Returns: Json }
      meta_ads_dashboard: {
        Args: { _from: string; _to: string }
        Returns: Json
      }
      next_erplain_mo_reference: {
        Args: Record<PropertyKey, never>
        Returns: {
          num: number
          reference: string
        }[]
      }
      norm_rule_text: { Args: { _v: string }; Returns: string }
      normalize_product_plan_categories: {
        Args: { _data: Json }
        Returns: Json
      }
      price_import_baseline: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      price_import_commit: { Args: { _session: string }; Returns: Json }
      price_sku_key: { Args: { _sku: string }; Returns: string }
      reattach_price_catalog: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      rule_text_matches: {
        Args: { _op: string; _text: string; _value: string }
        Returns: boolean
      }
      sales_accounting_audit: {
        Args: { _from: string; _to: string }
        Returns: Json
      }
      sales_b2b_clients: {
        Args: { _from: string; _keys: string[]; _to: string }
        Returns: Json
      }
      sales_breakdown: {
        Args: { _channels?: string[]; _from: string; _to: string }
        Returns: Json
      }
      sales_cancellation_pairs:
        | {
            Args: Record<PropertyKey, never>
            Returns: {
              credit_id: string
              invoice_id: string
              method: string
            }[]
          }
        | {
            Args: { _documents: Json }
            Returns: {
              credit_id: string
              invoice_id: string
              method: string
            }[]
          }
      sales_customer_product: {
        Args: { _from: string; _to: string }
        Returns: Json
      }
      sales_eur_factor: {
        Args: { _currency: string; _rate: number }
        Returns: number
      }
      sales_quality: { Args: { _from: string; _to: string }; Returns: Json }
      sales_raf_report: {
        Args: { _include_shipping?: boolean; _years: number[] }
        Returns: Json
      }
      sales_stats: {
        Args: {
          _channels?: string[]
          _from: string
          _include_shipping: boolean
          _ship_cost_per_doc?: number
          _to: string
        }
        Returns: Json
      }
      sales_unreferenced_lines: {
        Args: { _from: string; _to: string }
        Returns: Json
      }
      shopify_dashboard: { Args: { _from: string; _to: string }; Returns: Json }
    }
    Enums: {
      app_role:
        | "admin"
        | "finance"
        | "board"
        | "investisseur"
        | "lecteur"
        | "bureau_etude"
        | "production"
        | "marketing"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "admin",
        "finance",
        "board",
        "investisseur",
        "lecteur",
        "bureau_etude",
        "production",
        "marketing",
      ],
    },
  },
} as const
